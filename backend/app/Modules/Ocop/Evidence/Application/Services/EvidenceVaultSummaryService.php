<?php

namespace Modules\Ocop\Evidence\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Carbon;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Domain\Support\EvidenceChecklistSchemaRegistry;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;

class EvidenceVaultSummaryService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function buildSummary(?string $applicationId = null, ?string $criteriaVersionId = null): array
    {
        $scopedCoopId = $this->tenantContext->hasTenant()
            ? $this->tenantContext->getCooperativeId()
            : null;

        $application = null;
        if ($applicationId) {
            $application = OcopApplicationModel::with(['product', 'criteriaVersion.groups.criteria.indicators'])
                ->find($applicationId);
            if (!$application) {
                throw new DomainException('Không tìm thấy hồ sơ OCOP yêu cầu', 'APPLICATION_NOT_FOUND', null, 404);
            }
            if ($scopedCoopId && $application->cooperative_id !== $scopedCoopId) {
                throw new DomainException('Bạn không có quyền xem hồ sơ của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
        }

        // Resolve active/target CriteriaVersion dynamically (never hardcode QĐ 148)
        $activeVersion = null;
        if ($criteriaVersionId) {
            $activeVersion = CriteriaVersionModel::with(['groups.criteria.indicators'])->find($criteriaVersionId);
        } elseif ($application?->criteriaVersion) {
            $activeVersion = $application->criteriaVersion;
        } else {
            $activeVersion = CriteriaVersionModel::with(['groups.criteria.indicators'])
                ->whereIn('status', ['PUBLISHED', 'ACTIVE'])
                ->orderByRaw("CASE WHEN status = 'PUBLISHED' THEN 0 ELSE 1 END")
                ->orderBy('effective_from', 'desc')
                ->orderBy('created_at', 'desc')
                ->first();
        }

        $query = EvidenceModel::with(['currentVersion', 'indicators', 'application.product', 'uploader'])
            ->withCount('reusedCopies');

        if ($scopedCoopId) {
            $query->where('cooperative_id', $scopedCoopId);
        }

        if ($application) {
            // For a specific dossier view: show dossier's evidences; also include shared vault in separate counter
            $dossierEvidences = (clone $query)->where('application_id', $application->id)->get();
            $allTenantEvidences = $query->get();
        } else {
            $allTenantEvidences = $query->get();
            $dossierEvidences = $allTenantEvidences;
        }

        $today = Carbon::today()->toDateString();
        $soonBoundary = Carbon::today()->addDays(30)->toDateString();

        $totalSizeBytes = 0;
        $sha256Count = 0;
        $autoExtractedCount = 0;
        $verifiedCount = 0;
        $pendingCount = 0;
        $rejectedCount = 0;
        $expiredCount = 0;
        $expiringSoonCount = 0;
        $validExpiryCount = 0;
        $vaultCount = 0;
        $dossierOnlyCount = 0;

        foreach ($allTenantEvidences as $ev) {
            if ($ev->application_id === null) {
                $vaultCount++;
            } else {
                $dossierOnlyCount++;
            }

            $ver = $ev->currentVersion;
            if ($ver) {
                $totalSizeBytes += (int) ($ver->file_size ?? 0);
                if (!empty($ver->checksum)) {
                    $sha256Count++;
                }
            }

            $srcUpper = strtoupper((string) ($ev->source_type ?? ''));
            if ($srcUpper !== '' && !in_array($srcUpper, ['UPLOAD', 'FILE_UPLOAD', 'MANUAL'], true)) {
                $autoExtractedCount++;
            }

            if ($ev->status === 'VERIFIED') {
                $verifiedCount++;
            } elseif ($ev->status === 'REJECTED') {
                $rejectedCount++;
            } else {
                $pendingCount++;
            }

            $validToStr = $ev->valid_to?->format('Y-m-d');
            if ($validToStr) {
                if ($validToStr < $today) {
                    $expiredCount++;
                } elseif ($validToStr <= $soonBoundary) {
                    $expiringSoonCount++;
                } else {
                    $validExpiryCount++;
                }
            }
        }

        // Dynamic policy checklist evaluation
        $schemaItems = EvidenceChecklistSchemaRegistry::resolveForVersion($activeVersion);
        $checklistMatrix = [];
        $coveredRequired = 0;
        $totalRequired = 0;
        $coveredAll = 0;
        $driftAlertCount = 0;

        foreach ($schemaItems as $item) {
            $isRequired = ($item['mandatory_level'] ?? 'REQUIRED') === 'REQUIRED';
            if ($isRequired) {
                $totalRequired++;
            }

            $matched = [];
            $driftWarnings = [];
            $hasValidOrVerified = false;
            $hasPending = false;
            $hasExpiring = false;
            $hasExpired = false;
            $hasRejected = false;

            foreach ($dossierEvidences as $ev) {
                if (!EvidenceChecklistSchemaRegistry::matchesItem($item, $ev)) {
                    continue;
                }

                $validToStr = $ev->valid_to?->format('Y-m-d');
                $expStatus = 'NO_EXPIRY';
                if ($validToStr) {
                    if ($validToStr < $today) {
                        $expStatus = 'EXPIRED';
                        $hasExpired = true;
                    } elseif ($validToStr <= $soonBoundary) {
                        $expStatus = 'EXPIRING_SOON';
                        $hasExpiring = true;
                    } else {
                        $expStatus = 'VALID';
                    }
                }

                if ($ev->status === 'VERIFIED') {
                    $hasValidOrVerified = true;
                } elseif ($ev->status === 'REJECTED') {
                    $hasRejected = true;
                } else {
                    $hasPending = true;
                }

                $drift = EvidenceChecklistSchemaRegistry::detectRegulatoryDrift($item, $ev);
                if ($drift) {
                    $driftWarnings[] = [
                        'evidence_id' => $ev->id,
                        'title' => $ev->title,
                        'message' => $drift,
                    ];
                }

                $matched[] = [
                    'id' => $ev->id,
                    'title' => $ev->title,
                    'status' => $ev->status,
                    'expiry_status' => $expStatus,
                    'valid_to' => $validToStr,
                    'is_shared_vault' => $ev->application_id === null,
                    'application_number' => $ev->application?->application_number,
                    'semantic_tag' => $ev->semantic_tag,
                    'legal_reference' => $ev->legal_reference,
                ];
            }

            $driftAlertCount += count($driftWarnings);

            $slotStatus = 'MISSING';
            if (count($matched) === 0) {
                $slotStatus = ($item['mandatory_level'] ?? 'REQUIRED') === 'OPTIONAL'
                    ? 'OPTIONAL_EMPTY'
                    : 'MISSING';
            } else {
                $coveredAll++;
                if ($isRequired) {
                    $coveredRequired++;
                }

                if ($hasExpired && !$hasValidOrVerified) {
                    $slotStatus = 'EXPIRED';
                } elseif ($hasRejected && !$hasValidOrVerified && !$hasPending) {
                    $slotStatus = 'REJECTED';
                } elseif ($hasExpiring) {
                    $slotStatus = 'EXPIRING_SOON';
                } elseif ($hasValidOrVerified) {
                    $slotStatus = 'SATISFIED';
                } else {
                    $slotStatus = 'PENDING_REVIEW';
                }
            }

            $checklistMatrix[] = [
                'code' => $item['code'],
                'stt' => $item['stt'],
                'label' => $item['label'],
                'group' => $item['group'],
                'mandatory_level' => $item['mandatory_level'],
                'legal_basis' => $item['legal_basis'],
                'issuing_authority' => $item['issuing_authority'],
                'max_validity_months' => $item['max_validity_months'],
                'recommended_evidence_type' => $item['recommended_evidence_type'],
                'required_semantic_tags' => $item['required_semantic_tags'],
                'auto_extract_source' => $item['auto_extract_source'],
                'extra_fields_schema' => $item['extra_fields_schema'],
                'status' => $slotStatus,
                'matched_count' => count($matched),
                'matched_evidences' => $matched,
                'drift_warnings' => $driftWarnings,
            ];
        }

        // Dynamic indicators from the selected criteria version
        $availableIndicators = [];
        if ($activeVersion && $activeVersion->groups) {
            foreach ($activeVersion->groups as $group) {
                foreach ($group->criteria as $criterion) {
                    foreach ($criterion->indicators as $ind) {
                        $availableIndicators[] = [
                            'id' => $ind->id,
                            'code' => $ind->code,
                            'name' => $ind->name,
                            'criterion_name' => $criterion->name,
                            'group_code' => $group->code,
                            'group_name' => $group->name,
                            'required_evidence_tags' => $ind->required_evidence_tags ?? [],
                            'mandatory' => (bool) $ind->mandatory,
                        ];
                    }
                }
            }
        }

        $availableVersions = CriteriaVersionModel::query()
            ->orderByRaw("CASE WHEN status = 'PUBLISHED' THEN 0 WHEN status = 'ACTIVE' THEN 1 WHEN status = 'DRAFT' THEN 2 ELSE 3 END")
            ->orderBy('effective_from', 'desc')
            ->get(['id', 'version_code', 'name', 'status', 'effective_from', 'evidence_checklist_schema'])
            ->map(fn ($v) => [
                'id' => $v->id,
                'version_code' => $v->version_code,
                'name' => $v->name,
                'status' => $v->status,
                'effective_from' => $v->effective_from?->format('Y-m-d'),
                'is_custom_schema' => is_array($v->evidence_checklist_schema) && count($v->evidence_checklist_schema) > 0,
                'checklist_count' => is_array($v->evidence_checklist_schema) && count($v->evidence_checklist_schema) > 0
                    ? count($v->evidence_checklist_schema)
                    : count(EvidenceChecklistSchemaRegistry::DEFAULT_CHECKLIST_ITEMS),
            ])
            ->values()
            ->all();

        return [
            'stats' => [
                'total_count' => $allTenantEvidences->count(),
                'vault_count' => $vaultCount,
                'dossier_count' => $dossierOnlyCount,
                'verified_count' => $verifiedCount,
                'pending_count' => $pendingCount,
                'rejected_count' => $rejectedCount,
                'expired_count' => $expiredCount,
                'expiring_soon_count' => $expiringSoonCount,
                'valid_expiry_count' => $validExpiryCount,
                'total_size_bytes' => $totalSizeBytes,
                'sha256_verified_count' => $sha256Count,
                'auto_extracted_count' => $autoExtractedCount,
                'drift_alert_count' => $driftAlertCount,
                'checklist_total_items' => count($checklistMatrix),
                'checklist_covered_items' => $coveredAll,
                'checklist_required_total' => $totalRequired,
                'checklist_required_covered' => $coveredRequired,
            ],
            'criteria_version' => $activeVersion ? [
                'id' => $activeVersion->id,
                'version_code' => $activeVersion->version_code,
                'name' => $activeVersion->name,
                'status' => $activeVersion->status,
                'effective_from' => $activeVersion->effective_from?->format('Y-m-d'),
                'is_custom_schema' => is_array($activeVersion->evidence_checklist_schema) && count($activeVersion->evidence_checklist_schema) > 0,
            ] : null,
            'checklist_matrix' => $checklistMatrix,
            'available_criteria_versions' => $availableVersions,
            'available_indicators' => $availableIndicators,
            'allowed_evidence_types' => EvidenceChecklistSchemaRegistry::ALLOWED_EVIDENCE_TYPES,
        ];
    }

    public function updateChecklistSchema(string $criteriaVersionId, array $schemaItems): CriteriaVersionModel
    {
        $version = CriteriaVersionModel::find($criteriaVersionId);
        if (!$version) {
            throw new DomainException('Không tìm thấy phiên bản bộ tiêu chí OCOP', 'CRITERIA_VERSION_NOT_FOUND', null, 404);
        }

        if ($version->status === 'ARCHIVED') {
            throw new DomainException('Không thể chỉnh sửa cấu trúc minh chứng của phiên bản đã lưu trữ (ARCHIVED)', 'CRITERIA_VERSION_ARCHIVED', null, 400);
        }

        $before = ['evidence_checklist_schema' => $version->evidence_checklist_schema];

        $normalized = array_values(array_map(function (array $item, int $idx) {
            return [
                'code' => strtoupper(trim((string) $item['code'])),
                'stt' => (int) ($item['stt'] ?? ($idx + 1)),
                'label' => trim((string) $item['label']),
                'group' => strtoupper(trim((string) ($item['group'] ?? 'LEGAL'))),
                'mandatory_level' => strtoupper(trim((string) ($item['mandatory_level'] ?? 'REQUIRED'))),
                'legal_basis' => trim((string) ($item['legal_basis'] ?? '')),
                'issuing_authority' => trim((string) ($item['issuing_authority'] ?? '')),
                'max_validity_months' => isset($item['max_validity_months']) && $item['max_validity_months'] !== ''
                    ? (int) $item['max_validity_months']
                    : null,
                'recommended_evidence_type' => strtoupper(trim((string) ($item['recommended_evidence_type'] ?? 'LEGAL_DOCUMENT'))),
                'required_semantic_tags' => array_values(array_filter(array_map('strval', (array) ($item['required_semantic_tags'] ?? [])))),
                'auto_extract_source' => !empty($item['auto_extract_source']) ? (string) $item['auto_extract_source'] : null,
                'keywords' => array_values(array_filter(array_map('strval', (array) ($item['keywords'] ?? [])))),
                'extra_fields_schema' => array_values((array) ($item['extra_fields_schema'] ?? [])),
            ];
        }, $schemaItems, array_keys($schemaItems)));

        $version->update(['evidence_checklist_schema' => $normalized]);
        $version->refresh();

        $this->auditService->log(
            action: 'CRITERIA_EVIDENCE_SCHEMA_UPDATED',
            entityType: 'CriteriaVersion',
            entityId: $version->id,
            before: $before,
            after: ['items_count' => count($normalized), 'version_code' => $version->version_code],
            cooperativeId: $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null
        );

        return $version;
    }
}
