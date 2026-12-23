<?php

namespace Modules\Ocop\Dossier\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Application\DTOs\CreateOcopApplicationDTO;
use Modules\Ocop\Dossier\Application\DTOs\UpdateOcopApplicationDTO;
use Modules\Ocop\Dossier\Domain\Entities\OcopApplication;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;

class OcopApplicationService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function listApplications(array $filters = [], int $perPage = 15, string $sort = '-created_at'): LengthAwarePaginator
    {
        $query = OcopApplicationModel::with([
            'cooperative',
            'product',
            'criteriaVersion.framework',
            'criteriaVersion.groups.criteria.indicators',
            'criteriaVersion.mandatoryConditions',
            'criteriaVersion.scoringRules',
            'selfAssessments.indicator',
            'evidences.currentVersion',
            'evidences.indicators',
            'finalDecision',
        ]);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['product_id'])) {
            $query->where('product_id', $filters['product_id']);
        }

        if (!empty($filters['criteria_version_id'])) {
            $query->where('criteria_version_id', $filters['criteria_version_id']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where('application_number', $likeOp, $search);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['created_at', 'application_number', 'status', 'submitted_at'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('created_at', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getApplicationById(string $id): OcopApplicationModel
    {
        $app = OcopApplicationModel::withoutTenantScope()->with([
            'cooperative',
            'product',
            'criteriaVersion.framework',
            'criteriaVersion.groups.criteria.indicators',
            'selfAssessments.indicator',
            'evidences.currentVersion',
            'evidences.indicators',
            'reviews.reviewer',
            'finalDecision',
        ])->find($id);

        if (!$app) {
            throw new DomainException('Hồ sơ OCOP không tồn tại trong hệ thống', 'APPLICATION_NOT_FOUND', null, 404);
        }

        if ($this->tenantContext->hasTenant() && $app->cooperative_id !== $this->tenantContext->getCooperativeId()) {
            throw new DomainException('Bạn không có quyền truy cập hồ sơ OCOP của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        return $app;
    }

    public function createApplication(CreateOcopApplicationDTO $dto): OcopApplicationModel
    {
        $tenantId = $this->tenantContext->getCooperativeId();
        if (empty($tenantId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi khởi tạo hồ sơ OCOP', 'TENANT_REQUIRED', null, 400);
        }

        // Validate Product belongs to current HTX tenant
        $product = ProductModel::find($dto->productId);
        if (!$product || $product->cooperative_id !== $tenantId) {
            throw new DomainException('Sản phẩm không tồn tại hoặc không thuộc Hợp tác xã của bạn', 'PRODUCT_TENANT_MISMATCH', null, 400);
        }

        // Validate CriteriaVersion exists and is PUBLISHED or ACTIVE
        $version = CriteriaVersionModel::find($dto->criteriaVersionId);
        if (!$version || !in_array($version->status, ['PUBLISHED', 'ACTIVE'], true)) {
            throw new DomainException('Phiên bản bộ tiêu chí chưa được phát hành hoặc không hợp lệ', 'CRITERIA_VERSION_NOT_PUBLISHED', null, 400);
        }

        $appNumber = $dto->customApplicationNumber ?: strtoupper('HS-OCOP-'.now()->format('Y').'-'.Str::random(5));

        $exists = OcopApplicationModel::where('application_number', $appNumber)->exists();
        if ($exists) {
            throw new DomainException("Mã số hồ sơ OCOP [{$appNumber}] đã tồn tại trong hệ thống", 'DUPLICATE_APPLICATION_NUMBER', null, 409);
        }

        $domainEntity = new OcopApplication(
            id: (string) Str::uuid(),
            cooperativeId: $tenantId,
            productId: $product->id,
            criteriaVersionId: $version->id,
            applicationNumber: $appNumber,
            applicationType: $dto->applicationType,
            status: 'DRAFT'
        );

        $coop = CooperativeModel::find($tenantId);
        $legal = is_array($coop?->legal_information) ? $coop->legal_information : [];
        $contact = is_array($coop?->contact_information) ? $coop->contact_information : [];

        $subjectSnapshot = $coop ? [
            'legal_name' => $coop->legal_name,
            'cooperative_code' => $coop->cooperative_code,
            'tax_code' => $legal['tax_code'] ?? null,
            'representative_name' => $legal['representative_name'] ?? null,
            'address' => $contact['address'] ?? null,
            'phone_number' => $contact['phone'] ?? $contact['phone_number'] ?? null,
            'email' => $contact['email'] ?? null,
            'captured_at' => now()->toIso8601String(),
        ] : null;

        $rawMaterialNormalized = $this->resolveAndNormalizeRawMaterialInfo($tenantId, $dto->rawMaterialInfo, $product);

        $productSnapshot = [
            'product_code' => $product->product_code,
            'product_name' => $product->product_name,
            'category' => $product->category,
            'puc_code' => $product->puc_code,
            'gtin_barcode' => $product->gtin_barcode,
            'standard_applied' => $product->standard_applied,
            'raw_material_info' => $rawMaterialNormalized,
            'captured_at' => now()->toIso8601String(),
        ];

        $app = DB::transaction(function () use ($domainEntity, $dto, $product, $subjectSnapshot, $productSnapshot, $rawMaterialNormalized, $tenantId) {
            $created = OcopApplicationModel::create([
                'id' => $domainEntity->id,
                'cooperative_id' => $domainEntity->cooperativeId,
                'product_id' => $domainEntity->productId,
                'criteria_version_id' => $domainEntity->criteriaVersionId,
                'application_number' => $domainEntity->applicationNumber,
                'application_type' => $domainEntity->applicationType,
                'status' => $domainEntity->status,
                'target_star' => $dto->targetStar,
                'eval_year' => $dto->evalYear ?? (int) date('Y'),
                'eval_batch' => $dto->evalBatch,
                'eval_level' => $dto->evalLevel,
                'submission_deadline' => $dto->submissionDeadline,
                'commune_confirmation_status' => 'NOT_REQUESTED',
                'subject_snapshot' => $subjectSnapshot,
                'product_snapshot' => $productSnapshot,
                'raw_material_info' => $rawMaterialNormalized,
                'extra_fields' => $dto->extraFields !== null ? $this->sanitizeExtraFields($dto->extraFields) : null,
                'checklist_state' => OcopReadinessService::defaultChecklistState(),
            ]);

            $productUpdates = [
                'dossier_id' => $created->id,
                'ocop_status' => $product->ocop_status === 'CANDIDATE' || empty($product->ocop_status)
                    ? 'IN_EVALUATION'
                    : $product->ocop_status,
            ];

            if (!empty($dto->rawMaterialInfo['sync_to_product']) && (!empty($rawMaterialNormalized['plot_ids']) || !empty($rawMaterialNormalized['production_unit_ids']))) {
                $plotIds = $rawMaterialNormalized['plot_ids'] ?? [];
                $unitIds = $rawMaterialNormalized['production_unit_ids'] ?? [];
                $pucCodes = $rawMaterialNormalized['puc_codes'] ?? [];

                $productUpdates['farm_plot_ids'] = $plotIds;
                $productUpdates['farm_plot_id'] = $plotIds[0] ?? null;
                $productUpdates['production_unit_ids'] = $unitIds;
                $productUpdates['production_unit_id'] = $unitIds[0] ?? null;
                if (!empty($pucCodes)) {
                    $productUpdates['puc_code'] = implode(', ', $pucCodes);
                }
            }

            $product->update($productUpdates);

            $this->auditService->log(
                action: 'OCOP_APPLICATION_CREATED',
                entityType: 'OcopApplication',
                entityId: $created->id,
                after: $created->toArray(),
                cooperativeId: $tenantId
            );

            return $created;
        });

        return $app->load(['cooperative', 'product', 'criteriaVersion.framework', 'criteriaVersion.groups.criteria.indicators']);
    }

    public function updateApplication(string $id, UpdateOcopApplicationDTO $dto): OcopApplicationModel
    {
        $app = $this->getApplicationById($id);

        return DB::transaction(function () use ($app, $dto) {
            $lockedApp = OcopApplicationModel::withoutTenantScope()
                ->with(['product', 'cooperative', 'criteriaVersion'])
                ->where('id', $app->id)
                ->where('cooperative_id', $app->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedApp) {
                throw new DomainException('Hồ sơ OCOP không tồn tại trong hệ thống', 'APPLICATION_NOT_FOUND', null, 404);
            }

            $before = $lockedApp->toArray();

            $domainEntity = new OcopApplication(
                id: $lockedApp->id,
                cooperativeId: $lockedApp->cooperative_id,
                productId: $lockedApp->product_id,
                criteriaVersionId: $lockedApp->criteria_version_id,
                applicationNumber: $lockedApp->application_number,
                applicationType: $lockedApp->application_type,
                status: $lockedApp->status
            );
            $domainEntity->assertEditable();

            $updates = [];
            if ($dto->applicationType !== null) {
                $updates['application_type'] = $dto->applicationType;
            }
            if ($dto->targetStar !== null) {
                $updates['target_star'] = $dto->targetStar;
            }
            if ($dto->evalYear !== null) {
                $updates['eval_year'] = $dto->evalYear;
            }
            if ($dto->evalBatch !== null) {
                $updates['eval_batch'] = $dto->evalBatch;
            }
            if ($dto->evalLevel !== null) {
                $updates['eval_level'] = $dto->evalLevel;
            }
            if ($dto->submissionDeadline !== null) {
                $updates['submission_deadline'] = $dto->submissionDeadline;
            }
            if ($dto->communeConfirmationStatus !== null) {
                $updates['commune_confirmation_status'] = $dto->communeConfirmationStatus;
                if ($dto->communeConfirmationStatus === 'CONFIRMED' && !$lockedApp->commune_confirmed_at) {
                    $updates['commune_confirmed_at'] = now();
                }
            }
            if ($dto->communeEvidenceId !== null) {
                if ($dto->communeEvidenceId !== '') {
                    $this->assertEvidenceBelongsToCooperative($dto->communeEvidenceId, $lockedApp->cooperative_id);
                }
                $updates['commune_evidence_id'] = $dto->communeEvidenceId ?: null;
            }
            if ($dto->rawMaterialInfo !== null) {
                $rawNormalized = $this->resolveAndNormalizeRawMaterialInfo($lockedApp->cooperative_id, $dto->rawMaterialInfo, $lockedApp->product);
                $updates['raw_material_info'] = $rawNormalized;

                if (!empty($dto->rawMaterialInfo['sync_to_product']) && (!empty($rawNormalized['plot_ids']) || !empty($rawNormalized['production_unit_ids'])) && $lockedApp->product) {
                    $plotIds = $rawNormalized['plot_ids'] ?? [];
                    $unitIds = $rawNormalized['production_unit_ids'] ?? [];
                    $pucCodes = $rawNormalized['puc_codes'] ?? [];
                    $prodUpdates = [
                        'farm_plot_ids' => $plotIds,
                        'farm_plot_id' => $plotIds[0] ?? null,
                        'production_unit_ids' => $unitIds,
                        'production_unit_id' => $unitIds[0] ?? null,
                    ];
                    if (!empty($pucCodes)) {
                        $prodUpdates['puc_code'] = implode(', ', $pucCodes);
                    }
                    $lockedApp->product->update($prodUpdates);
                }
            }

            if ($dto->extraFields !== null) {
                $existingExtra = is_array($lockedApp->extra_fields) ? $lockedApp->extra_fields : [];
                $updates['extra_fields'] = array_merge($existingExtra, $this->sanitizeExtraFields($dto->extraFields));
            }

            if (!empty($updates)) {
                $lockedApp->update($updates);

                $this->auditService->log(
                    action: 'OCOP_APPLICATION_UPDATED',
                    entityType: 'OcopApplication',
                    entityId: $lockedApp->id,
                    before: $before,
                    after: $lockedApp->toArray(),
                    cooperativeId: $lockedApp->cooperative_id
                );
            }

            return $lockedApp->fresh(['cooperative', 'product', 'criteriaVersion.framework']);
        });
    }

    private function resolveAndNormalizeRawMaterialInfo(string $tenantId, ?array $input, ?ProductModel $product = null): ?array
    {
        if ($input === null) {
            if (!$product) {
                return null;
            }
            $plotIds = array_values(array_unique(array_filter(array_merge(
                is_array($product->farm_plot_ids) ? $product->farm_plot_ids : [],
                $product->farm_plot_id ? [$product->farm_plot_id] : []
            ))));
            $prodUnitIds = array_values(array_unique(array_filter(array_merge(
                is_array($product->production_unit_ids) ? $product->production_unit_ids : [],
                $product->production_unit_id ? [$product->production_unit_id] : []
            ))));
            if (empty($plotIds) && empty($prodUnitIds) && empty($product->puc_code)) {
                return null;
            }
            $input = [
                'plot_ids' => $plotIds,
                'production_unit_ids' => $prodUnitIds,
            ];
        }

        $plotIds = array_values(array_unique(array_filter(array_map('strval', $input['plot_ids'] ?? []))));
        $explicitUnitIds = array_values(array_unique(array_filter(array_map('strval', $input['production_unit_ids'] ?? []))));
        $unitIds = [];
        $pucCodes = [];
        $totalAreaHa = 0.0;
        $totalYieldTons = 0.0;
        $unitNames = [];

        if (!empty($explicitUnitIds)) {
            $explicitUnits = ProductionUnitModel::withoutGlobalScope('tenant')
                ->whereIn('id', $explicitUnitIds)
                ->where('cooperative_id', $tenantId)
                ->get();
            if ($explicitUnits->count() !== count($explicitUnitIds)) {
                throw new DomainException(
                    'Có vùng trồng không tồn tại hoặc không thuộc Hợp tác xã hiện tại.',
                    'PRODUCTION_UNIT_TENANT_MISMATCH',
                    null,
                    422
                );
            }
            foreach ($explicitUnits as $eu) {
                $unitIds[] = $eu->id;
                if (!empty($eu->name)) {
                    $unitNames[] = $eu->name;
                }
                $reg = is_array($eu->registration_information) ? $eu->registration_information : [];
                $puc = trim((string) ($reg['puc_code'] ?? $eu->unit_code ?? ''));
                if ($puc !== '') {
                    $pucCodes[] = $puc;
                }
                if (empty($plotIds)) {
                    $totalAreaHa += (float) ($eu->area ?? 0);
                }
            }
        }

        if (!empty($plotIds)) {
            $plots = FarmPlotModel::withoutGlobalScope('tenant')
                ->with('productionUnit')
                ->whereIn('id', $plotIds)
                ->get();

            if ($plots->count() !== count($plotIds)) {
                throw new DomainException(
                    'Có thửa đất vùng nguyên liệu không tồn tại trong hệ thống.',
                    'FARM_PLOT_TENANT_MISMATCH',
                    null,
                    422
                );
            }

            foreach ($plots as $plot) {
                if (!$plot->productionUnit || $plot->productionUnit->cooperative_id !== $tenantId) {
                    throw new DomainException(
                        'Thửa đất vùng nguyên liệu không thuộc Hợp tác xã hiện tại.',
                        'FARM_PLOT_TENANT_MISMATCH',
                        null,
                        422
                    );
                }
                $unitIds[] = $plot->production_unit_id;
                $area = (float) ($plot->area ?? 0);
                $totalAreaHa += $area;
                $quotaTons = $plot->max_harvest_quota_kg ? ((float) $plot->max_harvest_quota_kg / 1000.0) : 0.0;
                $totalYieldTons += $quotaTons;
                if (!empty($plot->productionUnit->name)) {
                    $unitNames[] = $plot->productionUnit->name;
                }
                $reg = is_array($plot->productionUnit->registration_information) ? $plot->productionUnit->registration_information : [];
                $puc = trim((string) ($reg['puc_code'] ?? $plot->productionUnit->unit_code ?? ''));
                if ($puc !== '') {
                    $pucCodes[] = $puc;
                }
            }
        } elseif (empty($explicitUnitIds) && !empty($product?->puc_code)) {
            $pucCodes = array_values(array_unique(array_filter(array_map('trim', explode(',', (string) $product->puc_code)))));
        }

        $uniqueUnits = array_values(array_unique(array_filter($unitIds)));
        $uniquePucs = array_values(array_unique(array_filter($pucCodes)));
        $uniqueNames = array_values(array_unique(array_filter($unitNames)));

        $locationText = trim((string) ($input['location_text'] ?? ''));
        if ($locationText === '' && (!empty($uniqueNames) || !empty($uniquePucs))) {
            $prefix = !empty($uniqueNames) ? implode(' & ', $uniqueNames) : 'Vùng trồng HTX';
            $locationText = !empty($uniquePucs)
                ? "{$prefix} (Mã số vùng trồng: ".implode(', ', $uniquePucs).')'.(!empty($plotIds) ? ' • '.count($plotIds).' thửa đất liên kết' : '')
                : $prefix;
        }

        $areaHa = trim((string) ($input['area_ha'] ?? ''));
        if ($areaHa === '' && $totalAreaHa > 0) {
            $areaHa = round($totalAreaHa, 2).' ha';
        }

        $annualYield = trim((string) ($input['annual_yield'] ?? ''));
        if ($annualYield === '' && $totalYieldTons > 0) {
            $annualYield = round($totalYieldTons, 1).' tấn/năm';
        }

        return [
            'location_text' => $locationText !== '' ? $locationText : null,
            'area_ha' => $areaHa !== '' ? $areaHa : null,
            'annual_yield' => $annualYield !== '' ? $annualYield : null,
            'plot_ids' => $plotIds,
            'production_unit_ids' => $uniqueUnits,
            'puc_codes' => $uniquePucs,
        ];
    }

    public function markReadyForSubmission(string $id): OcopApplicationModel
    {
        $app = $this->getApplicationById($id);

        $domainEntity = new OcopApplication(
            id: $app->id,
            cooperativeId: $app->cooperative_id,
            productId: $app->product_id,
            criteriaVersionId: $app->criteria_version_id,
            applicationNumber: $app->application_number,
            applicationType: $app->application_type,
            status: $app->status
        );
        $domainEntity->assertEditable();

        $readiness = app(OcopReadinessService::class)->evaluate($app);
        $totalIndicators = (int) $readiness['self_assessment']['total_indicators'];
        $assessedIndicators = (int) $readiness['self_assessment']['assessed_indicators'];
        $blockers = $readiness['submission_blockers'] ?? [];

        $domainEntity->markReadyForSubmission($totalIndicators, $assessedIndicators, $blockers);

        $app->update(['status' => $domainEntity->status]);

        $this->auditService->log(
            action: 'OCOP_APPLICATION_READY_FOR_SUBMISSION',
            entityType: 'OcopApplication',
            entityId: $app->id,
            after: $app->toArray(),
            cooperativeId: $app->cooperative_id
        );

        return $app->fresh(['cooperative', 'product', 'criteriaVersion.framework', 'selfAssessments']);
    }

    public function submitApplication(string $id, ?string $actorId = null): OcopApplicationModel
    {
        $app = $this->getApplicationById($id);

        return DB::transaction(function () use ($app, $actorId) {
            $lockedApp = OcopApplicationModel::withoutTenantScope()
                ->where('id', $app->id)
                ->where('cooperative_id', $app->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedApp) {
                throw new DomainException('Hồ sơ OCOP không tồn tại trong hệ thống', 'APPLICATION_NOT_FOUND', null, 404);
            }

            $domainEntity = new OcopApplication(
                id: $lockedApp->id,
                cooperativeId: $lockedApp->cooperative_id,
                productId: $lockedApp->product_id,
                criteriaVersionId: $lockedApp->criteria_version_id,
                applicationNumber: $lockedApp->application_number,
                applicationType: $lockedApp->application_type,
                status: $lockedApp->status
            );
            $domainEntity->assertSubmittable();

            $readiness = app(OcopReadinessService::class)->evaluate($lockedApp);
            $totalIndicators = (int) $readiness['self_assessment']['total_indicators'];
            $assessedIndicators = (int) $readiness['self_assessment']['assessed_indicators'];
            $blockers = $readiness['submission_blockers'] ?? [];

            $domainEntity->submit($totalIndicators, $assessedIndicators, $blockers);

            $lockedApp->update([
                'status' => $domainEntity->status,
                'submitted_at' => $domainEntity->submittedAt,
                'submitted_by' => $actorId,
            ]);

            $this->auditService->log(
                action: 'OCOP_APPLICATION_SUBMITTED',
                entityType: 'OcopApplication',
                entityId: $lockedApp->id,
                after: $lockedApp->toArray(),
                actorId: $actorId,
                cooperativeId: $lockedApp->cooperative_id
            );

            return $lockedApp->fresh(['cooperative', 'product', 'criteriaVersion.framework', 'criteriaVersion.groups.criteria.indicators', 'selfAssessments', 'evidences.currentVersion', 'evidences.indicators']);
        });
    }

    public function syncSnapshots(string $id, ?string $actorId = null): OcopApplicationModel
    {
        $app = $this->getApplicationById($id);
        $domainEntity = new OcopApplication(
            id: $app->id,
            cooperativeId: $app->cooperative_id,
            productId: $app->product_id,
            criteriaVersionId: $app->criteria_version_id,
            applicationNumber: $app->application_number,
            applicationType: $app->application_type,
            status: $app->status
        );
        $domainEntity->assertEditable();

        $coop = $app->cooperative;
        $product = $app->product;
        $legal = is_array($coop?->legal_information) ? $coop->legal_information : [];
        $contact = is_array($coop?->contact_information) ? $coop->contact_information : [];

        $refreshedRawMaterial = $app->raw_material_info
            ?: $this->resolveAndNormalizeRawMaterialInfo($app->cooperative_id, null, $product);

        $app->update([
            'subject_snapshot' => $coop ? [
                'legal_name' => $coop->legal_name,
                'cooperative_code' => $coop->cooperative_code,
                'tax_code' => $legal['tax_code'] ?? null,
                'representative_name' => $legal['representative_name'] ?? null,
                'address' => $contact['address'] ?? null,
                'phone_number' => $contact['phone'] ?? $contact['phone_number'] ?? null,
                'email' => $contact['email'] ?? null,
                'captured_at' => now()->toIso8601String(),
            ] : $app->subject_snapshot,
            'product_snapshot' => $product ? [
                'product_code' => $product->product_code,
                'product_name' => $product->product_name,
                'category' => $product->category,
                'puc_code' => $product->puc_code,
                'gtin_barcode' => $product->gtin_barcode,
                'standard_applied' => $product->standard_applied,
                'raw_material_info' => $refreshedRawMaterial,
                'captured_at' => now()->toIso8601String(),
            ] : $app->product_snapshot,
            'raw_material_info' => $refreshedRawMaterial,
        ]);

        $this->auditService->log(
            action: 'OCOP_APPLICATION_SNAPSHOT_SYNCED',
            entityType: 'OcopApplication',
            entityId: $app->id,
            after: ['subject_snapshot' => $app->subject_snapshot, 'product_snapshot' => $app->product_snapshot],
            actorId: $actorId,
            cooperativeId: $app->cooperative_id
        );

        return $this->getApplicationById($id);
    }

    public function updateChecklist(string $id, array $items, ?string $actorId = null): OcopApplicationModel
    {
        $app = $this->getApplicationById($id);
        $domainEntity = new OcopApplication(
            id: $app->id,
            cooperativeId: $app->cooperative_id,
            productId: $app->product_id,
            criteriaVersionId: $app->criteria_version_id,
            applicationNumber: $app->application_number,
            applicationType: $app->application_type,
            status: $app->status
        );
        $domainEntity->assertEditable();

        $defaults = OcopReadinessService::defaultChecklistState();
        $defsByCode = collect(OcopReadinessService::CHECKLIST_DEFINITIONS)->keyBy('code');
        $state = array_merge($defaults, is_array($app->checklist_state) ? $app->checklist_state : []);
        foreach ($items as $code => $payload) {
            if (!isset($defaults[$code]) && !isset($state[$code])) {
                continue;
            }
            $nextStatus = (string) ($payload['status'] ?? ($state[$code]['status'] ?? 'PENDING'));
            $def = $defsByCode->get($code);
            if ($def && ($def['group'] ?? '') === 'A' && $nextStatus === 'NOT_APPLICABLE') {
                throw new DomainException(
                    "Đầu mục [{$def['label']}] thuộc Nhóm A bắt buộc theo QĐ 148/QĐ 1489, không thể đánh dấu Không áp dụng.",
                    'ERR_MANDATORY_CHECKLIST_NOT_APPLICABLE',
                    ['checklist_code' => $code],
                    422
                );
            }

            $linkedEvidenceId = array_key_exists('linked_evidence_id', $payload)
                ? $payload['linked_evidence_id']
                : ($state[$code]['linked_evidence_id'] ?? null);

            if (!empty($linkedEvidenceId)) {
                $this->assertEvidenceBelongsToCooperative((string) $linkedEvidenceId, $app->cooperative_id);
            }

            $state[$code] = [
                'status' => $nextStatus,
                'linked_evidence_id' => $linkedEvidenceId ?: null,
                'updated_at' => now()->toIso8601String(),
            ];
        }

        $app->update(['checklist_state' => $state]);

        $this->auditService->log(
            action: 'OCOP_APPLICATION_CHECKLIST_UPDATED',
            entityType: 'OcopApplication',
            entityId: $app->id,
            after: ['checklist_state' => $state],
            actorId: $actorId,
            cooperativeId: $app->cooperative_id
        );

        return $this->getApplicationById($id);
    }

    /**
     * @param  array<string, mixed>  $input
     * @return array<string, scalar|null>
     */
    private function sanitizeExtraFields(array $input): array
    {
        $clean = [];
        foreach ($input as $key => $value) {
            if (!is_string($key) || !preg_match('/^[a-zA-Z0-9_]{1,60}$/', $key)) {
                continue;
            }
            if ($value === null || is_bool($value) || is_int($value) || is_float($value)) {
                $clean[$key] = $value;
            } elseif (is_string($value)) {
                $clean[$key] = mb_substr(trim($value), 0, 2000);
            }
        }

        return $clean;
    }

    private function assertEvidenceBelongsToCooperative(string $evidenceId, string $cooperativeId): void
    {
        $evidence = EvidenceModel::withoutTenantScope()
            ->with(['application' => fn ($q) => $q->withoutTenantScope()])
            ->find($evidenceId);

        if (!$evidence) {
            throw new DomainException(
                'Minh chứng đính kèm không tồn tại trong hệ thống',
                'EVIDENCE_NOT_FOUND',
                null,
                404
            );
        }

        $ownerCoopId = $evidence->cooperative_id ?: $evidence->application?->cooperative_id;
        if (!$ownerCoopId || $ownerCoopId !== $cooperativeId) {
            throw new DomainException(
                'Bạn không có quyền liên kết minh chứng thuộc Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }
    }

    public function deleteApplication(string $id, ?string $actorId = null): void
    {
        $app = $this->getApplicationById($id);

        DB::transaction(function () use ($app, $actorId) {
            $lockedApp = OcopApplicationModel::withoutTenantScope()
                ->where('id', $app->id)
                ->where('cooperative_id', $app->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedApp) {
                throw new DomainException('Hồ sơ OCOP không tồn tại trong hệ thống', 'APPLICATION_NOT_FOUND', null, 404);
            }

            $domainEntity = new OcopApplication(
                id: $lockedApp->id,
                cooperativeId: $lockedApp->cooperative_id,
                productId: $lockedApp->product_id,
                criteriaVersionId: $lockedApp->criteria_version_id,
                applicationNumber: $lockedApp->application_number,
                applicationType: $lockedApp->application_type,
                status: $lockedApp->status
            );
            $domainEntity->assertCanDelete();

            $beforeData = $lockedApp->toArray();

            // Xóa các quan hệ phụ thuộc trước khi xóa hồ sơ
            $lockedApp->selfAssessments()->delete();
            $lockedApp->reviews()->delete();
            $lockedApp->evidences()->delete();

            $lockedApp->delete();

            $this->auditService->log(
                action: 'OCOP_APPLICATION_DELETED',
                entityType: 'OcopApplication',
                entityId: $lockedApp->id,
                before: $beforeData,
                actorId: $actorId,
                cooperativeId: $lockedApp->cooperative_id
            );
        });
    }

    private function countTotalIndicatorsInVersion(string $versionId): int
    {
        $version = CriteriaVersionModel::with('groups.criteria.indicators')->find($versionId);
        if (!$version) {
            return 0;
        }

        $count = 0;
        foreach ($version->groups as $group) {
            foreach ($group->criteria as $criterion) {
                $count += $criterion->indicators->count();
            }
        }

        return $count;
    }
}
