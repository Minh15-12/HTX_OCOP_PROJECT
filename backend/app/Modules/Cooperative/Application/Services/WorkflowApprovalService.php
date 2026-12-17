<?php

namespace Modules\Cooperative\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\WorkflowInstanceModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\WorkflowTransitionModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class WorkflowApprovalService
{
    public const STATES = [
        'DRAFT',
        'L1_SUBMITTED',
        'L2_ACCOUNTANT_REVIEWED',
        'L3_DIRECTOR_APPROVED',
        'L4_OWNER_FINALIZED',
        'REJECTED',
    ];

    private const NEXT_STATE_MAP = [
        'DRAFT' => 'L1_SUBMITTED',
        'REJECTED' => 'L1_SUBMITTED',
        'L1_SUBMITTED' => 'L2_ACCOUNTANT_REVIEWED',
        'L2_ACCOUNTANT_REVIEWED' => 'L3_DIRECTOR_APPROVED',
        'L3_DIRECTOR_APPROVED' => 'L4_OWNER_FINALIZED',
    ];

    private const REQUIRED_ROLES_BY_TARGET = [
        'L1_SUBMITTED' => ['HTX_STAFF', 'STOREKEEPER', 'AGRICULTURE_OFFICER', 'OCOP_PREPARER', 'ACCOUNTANT', 'HTX_DIRECTOR', 'HTX_OWNER', 'SYSTEM_ADMIN'],
        'L2_ACCOUNTANT_REVIEWED' => ['ACCOUNTANT', 'HTX_DIRECTOR', 'HTX_OWNER', 'SYSTEM_ADMIN'],
        'L3_DIRECTOR_APPROVED' => ['HTX_DIRECTOR', 'HTX_OWNER', 'SYSTEM_ADMIN'],
        'L4_OWNER_FINALIZED' => ['HTX_OWNER', 'SYSTEM_ADMIN'],
    ];

    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function listWorkflows(?string $state = null, ?string $entityType = null): Collection
    {
        $query = WorkflowInstanceModel::with(['transitions.actor'])->orderBy('updated_at', 'desc');
        if ($state) {
            $query->where('current_state', $state);
        }
        if ($entityType) {
            $query->where('entity_type', $entityType);
        }

        return $query->limit(100)->get();
    }

    public function getInstance(string $entityType, string $entityId, ?string $title = null): WorkflowInstanceModel
    {
        $coopId = $this->resolveCooperativeId();
        $instance = WorkflowInstanceModel::with(['transitions.actor'])
            ->where('cooperative_id', $coopId)
            ->where('entity_type', $entityType)
            ->where('entity_id', $entityId)
            ->first();

        if ($instance) {
            return $instance;
        }

        $virtual = new WorkflowInstanceModel([
            'cooperative_id' => $coopId,
            'entity_type' => $entityType,
            'entity_id' => $entityId,
            'title' => $title ?? "{$entityType} #{$entityId}",
            'current_state' => 'DRAFT',
        ]);
        $virtual->setRelation('transitions', collect());

        return $virtual;
    }

    public function getOrCreateInstance(string $entityType, string $entityId, ?string $title = null): WorkflowInstanceModel
    {
        $coopId = $this->resolveCooperativeId();

        return DB::transaction(function () use ($coopId, $entityType, $entityId, $title) {
            $instance = WorkflowInstanceModel::with(['transitions.actor'])
                ->where('cooperative_id', $coopId)
                ->where('entity_type', $entityType)
                ->where('entity_id', $entityId)
                ->lockForUpdate()
                ->first();

            if ($instance) {
                return $instance;
            }

            return WorkflowInstanceModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coopId,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'title' => $title ?? "{$entityType} #{$entityId}",
                'current_state' => 'DRAFT',
                'submitted_by' => auth()->check() ? auth()->id() : null,
                'started_at' => now(),
            ])->load(['transitions.actor']);
        });
    }

    public function advance(string $entityType, string $entityId, UserModel $actor, ?string $reason = null, ?string $title = null): WorkflowInstanceModel
    {
        $coopId = $this->resolveCooperativeId($actor);

        return DB::transaction(function () use ($coopId, $entityType, $entityId, $actor, $reason, $title) {
            $instance = WorkflowInstanceModel::where('cooperative_id', $coopId)
                ->where('entity_type', $entityType)
                ->where('entity_id', $entityId)
                ->lockForUpdate()
                ->first();

            if (!$instance) {
                $instance = WorkflowInstanceModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'entity_type' => $entityType,
                    'entity_id' => $entityId,
                    'title' => $title ?? "{$entityType} #{$entityId}",
                    'current_state' => 'DRAFT',
                    'submitted_by' => $actor->id,
                    'started_at' => now(),
                ]);
            }

            $fromState = $instance->current_state;
            $toState = self::NEXT_STATE_MAP[$fromState] ?? null;

            if (!$toState) {
                throw new DomainException(
                    "Quy trình đã ở trạng thái cuối [{$fromState}], không thể chuyển bước tiếp theo!",
                    'WORKFLOW_ALREADY_COMPLETED',
                    null,
                    422
                );
            }

            // Enforce role gate for each approval tier
            $allowedRoles = self::REQUIRED_ROLES_BY_TARGET[$toState] ?? [];
            $actorRoles = $actor->roles()->pluck('code')->toArray();
            if (!empty($allowedRoles) && empty(array_intersect($actorRoles, $allowedRoles))) {
                throw new DomainException(
                    "Vai trò của bạn không đủ thẩm quyền chuyển quy trình sang bước [{$toState}]!",
                    'WORKFLOW_ROLE_FORBIDDEN',
                    ['required_roles' => $allowedRoles, 'to_state' => $toState],
                    403
                );
            }

            // Enforce strict Separation of Duties (SoD) across the entire active approval cycle (including SYSTEM_ADMIN)
            if ($toState !== 'L1_SUBMITTED') {
                if ($instance->submitted_by && $instance->submitted_by === $actor->id) {
                    throw new DomainException(
                        'Vi phạm Bất kiêm nhiệm (SoD): Người trình duyệt ban đầu không được tự phê duyệt hồ sơ của mình!',
                        'SEPARATION_OF_DUTIES_VIOLATION',
                        null,
                        403
                    );
                }

                $latestReject = WorkflowTransitionModel::where('workflow_instance_id', $instance->id)
                    ->where('to_state', 'REJECTED')
                    ->orderByDesc('created_at')
                    ->first();

                $alreadyApprovedInCycle = WorkflowTransitionModel::where('workflow_instance_id', $instance->id)
                    ->where('actor_id', $actor->id)
                    ->when($latestReject, fn ($q) => $q->where('created_at', '>', $latestReject->created_at))
                    ->exists();

                if ($alreadyApprovedInCycle) {
                    throw new DomainException(
                        'Vi phạm Bất kiêm nhiệm (SoD): Mỗi cấp phê duyệt trong cùng chu kỳ phải do người kiểm soát độc lập thực hiện!',
                        'SEPARATION_OF_DUTIES_VIOLATION',
                        null,
                        403
                    );
                }
            }

            $updates = [
                'current_state' => $toState,
                'completed_at' => $toState === 'L4_OWNER_FINALIZED' ? now() : null,
            ];
            if ($toState === 'L1_SUBMITTED') {
                $updates['submitted_by'] = $actor->id;
            }
            $instance->update($updates);

            WorkflowTransitionModel::create([
                'id' => (string) Str::uuid(),
                'workflow_instance_id' => $instance->id,
                'from_state' => $fromState,
                'to_state' => $toState,
                'actor_id' => $actor->id,
                'reason' => $reason,
                'created_at' => now(),
            ]);

            $this->auditService->log(
                action: 'WORKFLOW_STAGE_ADVANCED',
                entityType: $entityType,
                entityId: $entityId,
                before: ['state' => $fromState],
                after: ['state' => $toState, 'reason' => $reason],
                actorId: $actor->id,
                cooperativeId: $coopId
            );

            return $instance->fresh(['transitions.actor']);
        });
    }

    public function reject(string $entityType, string $entityId, UserModel $actor, string $reason): WorkflowInstanceModel
    {
        if (trim($reason) === '') {
            throw new DomainException('Vui lòng nhập lý do từ chối phê duyệt', 'WORKFLOW_REJECT_REASON_REQUIRED', null, 422);
        }

        $allowedRejectRoles = ['ACCOUNTANT', 'HTX_DIRECTOR', 'HTX_OWNER', 'SYSTEM_ADMIN'];
        $actorRoles = $actor->roles()->pluck('code')->toArray();
        if (empty(array_intersect($actorRoles, $allowedRejectRoles))) {
            throw new DomainException(
                'Vai trò của bạn không có thẩm quyền từ chối quy trình phê duyệt!',
                'WORKFLOW_ROLE_FORBIDDEN',
                ['required_roles' => $allowedRejectRoles],
                403
            );
        }

        $coopId = $this->resolveCooperativeId($actor);

        return DB::transaction(function () use ($coopId, $entityType, $entityId, $actor, $reason) {
            $instance = WorkflowInstanceModel::where('cooperative_id', $coopId)
                ->where('entity_type', $entityType)
                ->where('entity_id', $entityId)
                ->lockForUpdate()
                ->first();

            if (!$instance) {
                throw new DomainException('Không tìm thấy luồng phê duyệt cho chứng từ này', 'WORKFLOW_NOT_FOUND', null, 404);
            }

            if ($instance->current_state === 'L4_OWNER_FINALIZED') {
                throw new DomainException('Hồ sơ đã phê duyệt cấp cao nhất (L4), không thể từ chối!', 'WORKFLOW_FINALIZED_LOCKED', null, 422);
            }

            if (in_array($instance->current_state, ['DRAFT', 'REJECTED'], true)) {
                throw new DomainException("Không thể từ chối hồ sơ ở trạng thái [{$instance->current_state}]", 'WORKFLOW_INVALID_STATE', null, 422);
            }

            $fromState = $instance->current_state;
            $instance->update([
                'current_state' => 'REJECTED',
                'completed_at' => null,
            ]);

            WorkflowTransitionModel::create([
                'id' => (string) Str::uuid(),
                'workflow_instance_id' => $instance->id,
                'from_state' => $fromState,
                'to_state' => 'REJECTED',
                'actor_id' => $actor->id,
                'reason' => $reason,
                'created_at' => now(),
            ]);

            $this->auditService->log(
                action: 'WORKFLOW_STAGE_REJECTED',
                entityType: $entityType,
                entityId: $entityId,
                before: ['state' => $fromState],
                after: ['state' => 'REJECTED', 'reason' => $reason],
                actorId: $actor->id,
                cooperativeId: $coopId
            );

            return $instance->fresh(['transitions.actor']);
        });
    }

    private function resolveCooperativeId(?UserModel $actor = null): string
    {
        $coopId = $this->tenantContext->hasTenant()
            ? $this->tenantContext->getCooperativeId()
            : ($actor?->cooperative_id ?? auth()->user()?->cooperative_id);

        if (!$coopId) {
            throw new DomainException('Thiếu ngữ cảnh Hợp tác xã khi xử lý phê duyệt', 'TENANT_CONTEXT_MISSING', null, 400);
        }

        return $coopId;
    }
}
