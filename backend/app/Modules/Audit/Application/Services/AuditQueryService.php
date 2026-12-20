<?php

namespace Modules\Audit\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Audit\Domain\Support\AuditMetadataClassifier;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Audit\Presentation\Http\Resources\AuditLogResource;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluationSessionModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\FinalDecisionModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;

class AuditQueryService
{
    private const WARNING_ACTION_TOKENS = [
        'REVERSED',
        'VOIDED',
        'AMENDED',
        'REJECTED',
        'SUSPENDED',
        'TERMINATED',
        'DELETED',
        'VIOLATION',
        'EXCEEDED',
        'RETURNED',
        'CANCELLED',
        'LOCKED',
        'FORCED',
        'DEACTIVATED',
    ];

    public function listAuditEvents(array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        $query = AuditEventModel::query()->with(['actor.roles']);

        $this->applyBaseFilters($query, $filters);

        if (!empty($filters['entity_type'])) {
            $query->where('entity_type', $filters['entity_type']);
        }

        if (!empty($filters['entity_id'])) {
            $query->where('entity_id', $filters['entity_id']);
        }

        if (!empty($filters['actor_id']) || !empty($filters['user_id'])) {
            $actorId = $filters['actor_id'] ?? $filters['user_id'];
            $query->where('actor_id', $actorId);
        }

        if (!empty($filters['action'])) {
            $query->where('action', $filters['action']);
        }

        if (!empty($filters['request_id'])) {
            $query->where('request_id', $filters['request_id']);
        }

        if (!empty($filters['module']) && strtoupper((string) $filters['module']) !== 'ALL') {
            $entityTypes = AuditMetadataClassifier::entityTypesForModule((string) $filters['module']);
            if (!empty($entityTypes)) {
                $query->whereIn('entity_type', $entityTypes);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        if (!empty($filters['severity']) && strtoupper((string) $filters['severity']) !== 'ALL') {
            $this->applySeverityFilter($query, strtoupper((string) $filters['severity']));
        }

        if (!empty($filters['search'])) {
            $term = mb_strtolower(trim((string) $filters['search']));
            $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $term).'%';

            $query->where(function (Builder $q) use ($like): void {
                $q->whereRaw('LOWER(action) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(entity_type) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(entity_id, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(request_id, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(ip_address, \'\')) LIKE ?', [$like])
                    ->orWhereRaw('LOWER(COALESCE(current_hash, \'\')) LIKE ?', [$like])
                    ->orWhereHas('actor', function (Builder $actorQ) use ($like): void {
                        $actorQ->whereRaw('LOWER(COALESCE(full_name, \'\')) LIKE ?', [$like])
                            ->orWhereRaw('LOWER(COALESCE(username, \'\')) LIKE ?', [$like]);
                    });
            });
        }

        return $query
            ->orderBy('created_at', 'desc')
            ->orderBy('id', 'desc')
            ->paginate($perPage);
    }

    public function getAuditSummary(array $filters = []): array
    {
        $baseQuery = AuditEventModel::query();
        $this->applyBaseFilters($baseQuery, $filters);

        // Efficient grouped aggregation by (entity_type, action) instead of loading JSONB payloads
        $groupedRows = (clone $baseQuery)
            ->select(['entity_type', 'action', DB::raw('COUNT(*) as total')])
            ->groupBy('entity_type', 'action')
            ->get();

        $totalEvents = 0;
        $severityCounts = [
            'SECURITY' => 0,
            'CRITICAL' => 0,
            'WARNING' => 0,
            'INFO' => 0,
        ];
        $moduleBreakdown = [];
        $entityTypeCounts = [];

        foreach ($groupedRows as $row) {
            $cnt = (int) $row->total;
            $entityType = (string) $row->entity_type;
            $action = (string) $row->action;

            $totalEvents += $cnt;
            $severity = AuditMetadataClassifier::classifySeverity($action);
            $severityCounts[$severity] = ($severityCounts[$severity] ?? 0) + $cnt;

            $module = AuditMetadataClassifier::classifyModule($entityType, $action);
            $moduleBreakdown[$module] = ($moduleBreakdown[$module] ?? 0) + $cnt;

            $entityTypeCounts[$entityType] = ($entityTypeCounts[$entityType] ?? 0) + $cnt;
        }

        arsort($entityTypeCounts);
        arsort($moduleBreakdown);

        $actorIds = (clone $baseQuery)
            ->whereNotNull('actor_id')
            ->distinct()
            ->pluck('actor_id')
            ->filter()
            ->values()
            ->all();

        $actors = empty($actorIds)
            ? []
            : UserModel::query()
                ->whereIn('id', $actorIds)
                ->orderBy('full_name')
                ->get(['id', 'full_name', 'username'])
                ->map(fn ($u) => [
                    'id' => $u->id,
                    'full_name' => $u->full_name,
                    'username' => $u->username,
                ])
                ->values()
                ->all();

        $missingHashCount = (clone $baseQuery)
            ->where(function (Builder $q): void {
                $q->whereNull('current_hash')->orWhere('current_hash', '');
            })
            ->count();

        $latestEvent = (clone $baseQuery)
            ->orderBy('created_at', 'desc')
            ->orderBy('id', 'desc')
            ->first(['id', 'current_hash', 'created_at']);

        $dbImmutabilityProtected = $this->checkDatabaseImmutabilityTrigger();

        return [
            'total_events' => $totalEvents,
            'security_events' => $severityCounts['SECURITY'],
            'critical_events' => $severityCounts['CRITICAL'],
            'warning_events' => $severityCounts['WARNING'],
            'info_events' => $severityCounts['INFO'],
            'unique_actors' => count($actorIds),
            'missing_hash_count' => $missingHashCount,
            'latest_block_hash' => $latestEvent?->current_hash ?: null,
            'latest_event_at' => $latestEvent?->created_at?->toIso8601String(),
            'db_immutability_protected' => $dbImmutabilityProtected,
            'hash_algorithm' => 'SHA-256 (NIST FIPS 180-4)',
            'module_breakdown' => (object) $moduleBreakdown,
            'facets' => [
                'entity_types' => array_keys($entityTypeCounts),
                'modules' => AuditMetadataClassifier::allModules(),
                'actors' => $actors,
            ],
        ];
    }

    public function getAuditEvent(string $id, ?string $scopedCooperativeId = null): AuditEventModel
    {
        $event = AuditEventModel::with(['actor.roles'])->find($id);

        if (!$event) {
            throw new DomainException(
                "Không tìm thấy bản ghi kiểm toán với ID: {$id}",
                'AUDIT_EVENT_NOT_FOUND',
                null,
                404
            );
        }

        if ($scopedCooperativeId !== null && $event->cooperative_id !== $scopedCooperativeId) {
            throw new DomainException(
                'Bạn không có quyền xem bản ghi kiểm toán của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        // Resolve immediate chain neighbors within the same cooperative/global partition
        $partitionBase = AuditEventModel::withoutGlobalScopes();
        if ($event->cooperative_id !== null) {
            $partitionBase->where('cooperative_id', $event->cooperative_id);
        } else {
            $partitionBase->whereNull('cooperative_id');
        }

        $prevEvent = (clone $partitionBase)
            ->where(function (Builder $q) use ($event): void {
                $q->where('created_at', '<', $event->created_at)
                    ->orWhere(function (Builder $tie) use ($event): void {
                        $tie->where('created_at', '=', $event->created_at)
                            ->where('id', '<', $event->id);
                    });
            })
            ->orderBy('created_at', 'desc')
            ->orderBy('id', 'desc')
            ->first(['id', 'current_hash', 'action', 'created_at']);

        $nextEvent = (clone $partitionBase)
            ->where(function (Builder $q) use ($event): void {
                $q->where('created_at', '>', $event->created_at)
                    ->orWhere(function (Builder $tie) use ($event): void {
                        $tie->where('created_at', '=', $event->created_at)
                            ->where('id', '>', $event->id);
                    });
            })
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc')
            ->first(['id', 'prev_hash', 'action', 'created_at']);

        $prevHashMatches = null;
        if (!empty($event->prev_hash)) {
            if ($prevEvent) {
                $prevHashMatches = $event->prev_hash === $prevEvent->current_hash;
            } else {
                $prevHashMatches = $event->prev_hash === str_repeat('0', 64);
            }
        }

        $event->setAttribute('chain_neighbors', [
            'prev_event_id' => $prevEvent?->id,
            'prev_event_action' => $prevEvent?->action,
            'next_event_id' => $nextEvent?->id,
            'next_event_action' => $nextEvent?->action,
            'prev_hash_matches' => $prevHashMatches,
        ]);

        return $event;
    }

    public function traceOcopApplication(string $applicationId, ?string $scopedCooperativeId = null): array
    {
        $application = OcopApplicationModel::with(['product', 'criteriaVersion', 'selfAssessments'])->find($applicationId);

        if (!$application) {
            throw new DomainException(
                "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                'APPLICATION_NOT_FOUND',
                null,
                404
            );
        }

        if ($scopedCooperativeId !== null && $application->cooperative_id !== $scopedCooperativeId) {
            throw new DomainException(
                'Bạn không có quyền truy vết hồ sơ OCOP của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        $evidences = EvidenceModel::with(['versions', 'links'])
            ->where('application_id', $applicationId)
            ->get();

        $session = EvaluationSessionModel::with(['assignments.scores', 'consolidatedResult.proposedClassification'])
            ->where('application_id', $applicationId)
            ->latest()
            ->first();

        $decision = FinalDecisionModel::where('application_id', $applicationId)
            ->latest('decision_date')
            ->first();

        $entityIds = array_filter([
            $applicationId,
            $session?->id,
            $decision?->id,
            ...$evidences->pluck('id')->toArray(),
        ]);

        $timelineQuery = AuditEventModel::with(['actor.roles'])->where(function (Builder $q) use ($entityIds, $applicationId): void {
            $q->whereIn('entity_id', $entityIds)
                ->orWhere('after_reference->application_id', $applicationId);
        });

        if ($scopedCooperativeId !== null) {
            $timelineQuery->where('cooperative_id', $scopedCooperativeId);
        }

        $auditTimeline = $timelineQuery
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        return [
            'application' => [
                'id' => $application->id,
                'application_number' => $application->application_number ?? null,
                'status' => $application->status,
                'product' => $application->product ? [
                    'id' => $application->product->id,
                    'name' => $application->product->product_name ?? $application->product->name ?? null,
                    'code' => $application->product->product_code ?? $application->product->code ?? null,
                ] : null,
                'self_assessments_count' => $application->selfAssessments->count(),
            ],
            'evidences' => $evidences->map(fn ($e) => [
                'id' => $e->id,
                'title' => $e->title,
                'evidence_type' => $e->evidence_type,
                'status' => $e->status,
                'versions_count' => $e->versions->count(),
                'links_count' => $e->links->count(),
            ]),
            'evaluation_session' => $session ? [
                'id' => $session->id,
                'status' => $session->status,
                'evaluators_count' => $session->assignments->count(),
                'consolidated_score' => $session->consolidatedResult?->total_score,
                'proposed_classification' => $session->consolidatedResult?->proposedClassification?->proposed_level,
            ] : null,
            'final_decision' => $decision ? [
                'id' => $decision->id,
                'decision_number' => $decision->decision_number,
                'decision_date' => $decision->decision_date?->format('Y-m-d'),
                'final_classification' => $decision->final_classification,
                'status' => $decision->status,
            ] : null,
            'audit_timeline' => AuditLogResource::collection($auditTimeline)->resolve(),
        ];
    }

    public function traceMember(string $memberId, ?string $scopedCooperativeId = null): array
    {
        $member = MemberModel::with(['capitalContributions', 'user'])->find($memberId);

        if (!$member) {
            throw new DomainException(
                "Không tìm thấy xã viên với ID: {$memberId}",
                'MEMBER_NOT_FOUND',
                null,
                404
            );
        }

        if ($scopedCooperativeId !== null && $member->cooperative_id !== $scopedCooperativeId) {
            throw new DomainException(
                'Bạn không có quyền truy vết xã viên của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        $capitalIds = $member->capitalContributions->pluck('id')->toArray();
        $entityIds = array_merge([$memberId], $capitalIds);

        $eventsQuery = AuditEventModel::with(['actor.roles'])->where(function (Builder $q) use ($entityIds, $memberId): void {
            $q->whereIn('entity_id', $entityIds)
                ->orWhere(function (Builder $sub) use ($memberId): void {
                    $sub->where('entity_type', 'Member')->where('entity_id', $memberId);
                });
        });

        if ($scopedCooperativeId !== null) {
            $eventsQuery->where('cooperative_id', $scopedCooperativeId);
        }

        $events = $eventsQuery
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        return [
            'member' => [
                'id' => $member->id,
                'member_code' => $member->member_code,
                'full_name' => $member->identity_information['full_name'] ?? null,
                'citizen_id' => $member->identity_information['citizen_id'] ?? null,
                'status' => $member->status,
                'admission_date' => $member->admission_date?->format('Y-m-d'),
                'committed_capital' => (float) $member->committed_capital,
            ],
            'audit_timeline' => $events->map(fn ($ev) => [
                'id' => $ev->id,
                'action' => $ev->action,
                'entity_type' => $ev->entity_type,
                'entity_id' => $ev->entity_id,
                'actor_id' => $ev->actor_id,
                'actor_name' => $ev->actor?->full_name,
                'actor_username' => $ev->actor?->username,
                'actor_roles' => $ev->actor?->roles?->map(fn ($r) => [
                    'code' => $r->code ?? $r->name,
                    'name' => $r->name ?? $r->code,
                ])->values()->all() ?? [],
                'module' => AuditMetadataClassifier::classifyModule((string) $ev->entity_type, (string) $ev->action),
                'severity' => AuditMetadataClassifier::classifySeverity((string) $ev->action),
                'before' => AuditMetadataClassifier::sanitizePayload($ev->before_reference),
                'after' => AuditMetadataClassifier::sanitizePayload($ev->after_reference),
                'ip_address' => $ev->ip_address,
                'request_id' => $ev->request_id,
                'prev_hash' => $ev->prev_hash,
                'current_hash' => $ev->current_hash,
                'timestamp' => $ev->created_at?->toIso8601String(),
            ])->toArray(),
        ];
    }

    public function traceEntity(string $entityType, string $entityId, ?string $scopedCooperativeId = null): array
    {
        $query = AuditEventModel::with(['actor.roles'])
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId);

        if ($scopedCooperativeId !== null) {
            $query->where('cooperative_id', $scopedCooperativeId);
        }

        $events = $query
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc')
            ->get();

        return [
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'module' => AuditMetadataClassifier::classifyModule($entityType),
            'events_count' => $events->count(),
            'audit_timeline' => AuditLogResource::collection($events)->resolve(),
        ];
    }

    public function verifyHashChain(?string $cooperativeId = null, bool $globalOnly = false): array
    {
        $query = AuditEventModel::withoutGlobalScopes()
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc');

        if ($cooperativeId !== null) {
            $query->where('cooperative_id', $cooperativeId);
        } elseif ($globalOnly) {
            $query->whereNull('cooperative_id');
        }

        $events = $query->get();
        $totalEvents = $events->count();
        $brokenLinks = [];
        $verifiedCount = 0;
        $latestHash = null;

        // Partition strictly by chain scope (cooperative UUID or __GLOBAL__) so unrelated tenants never cross-link
        $partitions = $events->groupBy(fn ($ev) => $ev->cooperative_id ?: '__GLOBAL__');

        foreach ($partitions as $chainEvents) {
            $expectedPrevHash = null;

            foreach ($chainEvents->values() as $index => $event) {
                $hasAnomaly = false;

                if ($index === 0 && !empty($event->prev_hash) && $event->prev_hash !== str_repeat('0', 64)) {
                    $brokenLinks[] = [
                        'event_id' => $event->id,
                        'action' => $event->action,
                        'entity_type' => $event->entity_type,
                        'index' => $index,
                        'anomaly_type' => 'GENESIS_LINK_MISMATCH',
                        'description' => 'Bản ghi kiểm toán đầu tiên có prev_hash trỏ tới khối trước không tồn tại (dấu hiệu bị xóa phần đầu chuỗi)',
                        'expected' => str_repeat('0', 64),
                        'actual' => $event->prev_hash,
                        'timestamp' => $event->created_at?->toIso8601String(),
                    ];
                    $hasAnomaly = true;
                }

                if ($expectedPrevHash !== null && $event->prev_hash !== $expectedPrevHash) {
                    $brokenLinks[] = [
                        'event_id' => $event->id,
                        'action' => $event->action,
                        'entity_type' => $event->entity_type,
                        'index' => $index,
                        'anomaly_type' => 'CHAIN_LINK_MISMATCH',
                        'description' => 'prev_hash không khớp với current_hash của khối kiểm toán liền trước',
                        'expected' => $expectedPrevHash,
                        'actual' => $event->prev_hash,
                        'timestamp' => $event->created_at?->toIso8601String(),
                    ];
                    $hasAnomaly = true;
                }

                if (empty($event->current_hash)) {
                    $brokenLinks[] = [
                        'event_id' => $event->id,
                        'action' => $event->action,
                        'entity_type' => $event->entity_type,
                        'index' => $index,
                        'anomaly_type' => 'MISSING_HASH',
                        'description' => 'Bản ghi kiểm toán bị thiếu mã băm SHA-256 (current_hash rỗng)',
                        'expected' => '64-hex SHA-256',
                        'actual' => null,
                        'timestamp' => $event->created_at?->toIso8601String(),
                    ];
                    $hasAnomaly = true;
                } else {
                    $recomputedHash = AuditService::computeEventHash([
                        'action' => $event->action,
                        'entity_type' => $event->entity_type,
                        'entity_id' => $event->entity_id,
                        'before' => $event->before_reference,
                        'after' => $event->after_reference,
                        'actor_id' => $event->actor_id,
                        'cooperative_id' => $event->cooperative_id,
                        'request_id' => $event->request_id,
                    ], $event->prev_hash ?? '');
                    if ($event->current_hash !== $recomputedHash) {
                        $brokenLinks[] = [
                            'event_id' => $event->id,
                            'action' => $event->action,
                            'entity_type' => $event->entity_type,
                            'index' => $index,
                            'anomaly_type' => 'PAYLOAD_TAMPERED',
                            'description' => 'current_hash không khớp với nội dung bản ghi kiểm toán (dấu hiệu bị sửa đổi trực tiếp trong CSDL)',
                            'expected' => $recomputedHash,
                            'actual' => $event->current_hash,
                            'timestamp' => $event->created_at?->toIso8601String(),
                        ];
                        $hasAnomaly = true;
                    }
                }

                if (!$hasAnomaly) {
                    $verifiedCount++;
                }

                $expectedPrevHash = $event->current_hash ?: $event->prev_hash;
                $latestHash = $expectedPrevHash;
            }
        }

        $integrityScore = $totalEvents > 0
            ? round(($verifiedCount / $totalEvents) * 100, 1)
            : 100.0;

        return [
            'is_valid' => count($brokenLinks) === 0,
            'integrity_score' => $integrityScore,
            'total_blocks_checked' => $totalEvents,
            'verified_continuous_blocks' => $verifiedCount,
            'anomaly_count' => count($brokenLinks),
            'anomalies' => $brokenLinks,
            'latest_block_hash' => $latestHash ?: str_repeat('0', 64),
            'algorithm' => 'SHA-256 Tamper-Evident Chaining',
            'verified_at' => now()->toIso8601String(),
            'compliance_standard' => 'TCVN 12850 & Luật HTX 2023',
        ];
    }

    private function applyBaseFilters(Builder $query, array $filters): void
    {
        if (!empty($filters['cooperative_id'])) {
            $query->where('cooperative_id', $filters['cooperative_id']);
        }

        if (!empty($filters['date_from'])) {
            $rawFrom = trim((string) $filters['date_from']);
            $parsedFrom = preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawFrom)
                ? Carbon::parse($rawFrom)->startOfDay()
                : $rawFrom;
            $query->where('created_at', '>=', $parsedFrom);
        }

        if (!empty($filters['date_to'])) {
            $rawTo = trim((string) $filters['date_to']);
            $parsedTo = preg_match('/^\d{4}-\d{2}-\d{2}$/', $rawTo)
                ? Carbon::parse($rawTo)->endOfDay()
                : $rawTo;
            $query->where('created_at', '<=', $parsedTo);
        }
    }

    private function applySeverityFilter(Builder $query, string $severity): void
    {
        $securityActions = AuditMetadataClassifier::SECURITY_ACTIONS;
        $criticalOnlyActions = array_values(array_diff(
            AuditMetadataClassifier::CRITICAL_TRANSACTIONAL_ACTIONS,
            $securityActions
        ));

        if ($severity === 'SECURITY') {
            $query->where(function (Builder $q) use ($securityActions): void {
                $q->whereRaw("UPPER(action) LIKE 'SECURITY_ALERT%'")
                    ->orWhereIn(DB::raw('UPPER(action)'), $securityActions);
            });

            return;
        }

        if ($severity === 'CRITICAL') {
            $query->whereIn(DB::raw('UPPER(action)'), $criticalOnlyActions);

            return;
        }

        if ($severity === 'WARNING') {
            $query->whereNot(function (Builder $q) use ($securityActions): void {
                $q->whereRaw("UPPER(action) LIKE 'SECURITY_ALERT%'")
                    ->orWhereIn(DB::raw('UPPER(action)'), $securityActions);
            })->whereNotIn(DB::raw('UPPER(action)'), $criticalOnlyActions)
                ->where(function (Builder $q): void {
                    foreach (self::WARNING_ACTION_TOKENS as $idx => $token) {
                        $method = $idx === 0 ? 'whereRaw' : 'orWhereRaw';
                        $q->{$method}('UPPER(action) LIKE ?', ['%'.$token.'%']);
                    }
                });

            return;
        }

        if ($severity === 'INFO') {
            $query->whereNot(function (Builder $q) use ($securityActions): void {
                $q->whereRaw("UPPER(action) LIKE 'SECURITY_ALERT%'")
                    ->orWhereIn(DB::raw('UPPER(action)'), $securityActions);
            })->whereNotIn(DB::raw('UPPER(action)'), $criticalOnlyActions)
                ->whereNot(function (Builder $q): void {
                    foreach (self::WARNING_ACTION_TOKENS as $idx => $token) {
                        $method = $idx === 0 ? 'whereRaw' : 'orWhereRaw';
                        $q->{$method}('UPPER(action) LIKE ?', ['%'.$token.'%']);
                    }
                });
        }
    }

    private function checkDatabaseImmutabilityTrigger(): bool
    {
        if (DB::connection()->getDriverName() !== 'pgsql') {
            return false;
        }

        try {
            $exists = DB::selectOne(
                "SELECT 1 AS active FROM pg_trigger WHERE tgname = 'trg_audit_events_immutable' AND tgenabled <> 'D' LIMIT 1"
            );

            return $exists !== null;
        } catch (\Throwable) {
            return false;
        }
    }
}
