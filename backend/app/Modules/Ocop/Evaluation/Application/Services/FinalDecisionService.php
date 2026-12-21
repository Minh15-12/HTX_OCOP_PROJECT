<?php

namespace Modules\Ocop\Evaluation\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evaluation\Application\DTOs\ApproveFinalDecisionDTO;
use Modules\Ocop\Evaluation\Application\DTOs\RejectApplicationDTO;
use Modules\Ocop\Evaluation\Domain\Entities\FinalDecision;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluationSessionModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\FinalDecisionModel;

class FinalDecisionService
{
    public function __construct(
        private readonly AuditService $auditService,
        private readonly TenantContext $tenantContext
    ) {}

    public function approve(string $applicationId, ApproveFinalDecisionDTO $dto): FinalDecisionModel
    {
        $application = OcopApplicationModel::withoutTenantScope()->find($applicationId);
        if (!$application) {
            throw new DomainException(
                "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                'APPLICATION_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertApplicationTenantAccess($application->cooperative_id);

        return DB::transaction(function () use ($applicationId, $dto) {
            $lockedApp = OcopApplicationModel::withoutTenantScope()
                ->where('id', $applicationId)
                ->lockForUpdate()
                ->first();
            if (!$lockedApp) {
                throw new DomainException(
                    "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                    'APPLICATION_NOT_FOUND',
                    null,
                    404
                );
            }

            if (!in_array($lockedApp->status, ['SUBMITTED', 'IN_EVALUATION', 'CONSOLIDATED'], true)) {
                throw new DomainException(
                    "Hồ sơ đang ở trạng thái [{$lockedApp->status}], chưa nộp hoặc đã chốt quyết định, không thể ban hành công nhận.",
                    'APPLICATION_NOT_READY_FOR_DECISION',
                    ['current_status' => $lockedApp->status],
                    422
                );
            }

            if (FinalDecisionModel::where('application_id', $applicationId)->where('status', 'ISSUED')->exists()) {
                throw new DomainException(
                    'Hồ sơ OCOP này đã được ban hành Quyết định công nhận chính thức trước đó.',
                    'ERR_DECISION_ALREADY_ISSUED',
                    null,
                    409
                );
            }

            $hasUnconsolidatedSession = EvaluationSessionModel::where('application_id', $applicationId)
                ->whereNotIn('status', ['CONSOLIDATED', 'COMPLETED', 'CANCELLED'])
                ->exists();
            if ($hasUnconsolidatedSession) {
                throw new DomainException(
                    'Phiên đánh giá của Hội đồng OCOP chưa hoàn tất tổng hợp điểm (CONSOLIDATED), không thể ban hành quyết định.',
                    'ERR_SESSION_NOT_CONSOLIDATED',
                    null,
                    422
                );
            }

            $latestSession = EvaluationSessionModel::with('councilLevel')
                ->where('application_id', $applicationId)
                ->orderByDesc('created_at')
                ->first();

            $normalizedStar = strtoupper((string) $dto->finalClassification);
            if (in_array($normalizedStar, ['5_STAR', 'FIVE_STAR'], true)) {
                $councilType = strtoupper((string) ($latestSession?->councilLevel?->level_type ?? $lockedApp->eval_level ?? ''));
                if (!str_contains($councilType, 'CENTRAL')) {
                    throw new DomainException(
                        'Theo Quyết định 148/QĐ-TTg & 1489/QĐ-TTg, thẩm quyền công nhận hạng 5 sao (5_STAR) thuộc Hội đồng OCOP cấp Trung ương (CENTRAL).',
                        'ERR_QD1489_CENTRAL_COUNCIL_REQUIRED',
                        ['council_level' => $councilType],
                        422
                    );
                }
            }

            // Validate via Domain Entity
            $domainDecision = new FinalDecision(
                id: (string) Str::uuid(),
                applicationId: $applicationId,
                decisionNumber: $dto->decisionNumber,
                decisionDate: $dto->decisionDate,
                finalClassification: $dto->finalClassification,
                authorityReference: $dto->authorityReference,
                effectiveDate: $dto->effectiveDate,
                documentReference: $dto->documentReference
            );

            $decisionModel = FinalDecisionModel::create([
                'id' => $domainDecision->id,
                'application_id' => $domainDecision->applicationId,
                'decision_number' => $domainDecision->decisionNumber,
                'decision_date' => $domainDecision->decisionDate,
                'final_classification' => $domainDecision->finalClassification,
                'authority_reference' => $domainDecision->authorityReference,
                'effective_date' => $domainDecision->effectiveDate,
                'document_reference' => $domainDecision->documentReference,
                'status' => 'ISSUED',
            ]);

            $lockedApp->update(['status' => 'APPROVED']);

            $this->auditService->log(
                action: 'OCOP_RESULT_APPROVED',
                entityType: 'FinalDecision',
                entityId: $decisionModel->id,
                after: [
                    'decision_number' => $decisionModel->decision_number,
                    'final_classification' => $decisionModel->final_classification,
                    'expiration_date' => $domainDecision->getExpirationDate(),
                ],
                cooperativeId: $lockedApp->cooperative_id
            );

            return $decisionModel->load('application');
        });
    }

    public function reject(string $applicationId, RejectApplicationDTO $dto): FinalDecisionModel
    {
        $application = OcopApplicationModel::withoutTenantScope()->find($applicationId);
        if (!$application) {
            throw new DomainException(
                "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                'APPLICATION_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertApplicationTenantAccess($application->cooperative_id);

        return DB::transaction(function () use ($applicationId, $dto) {
            $lockedApp = OcopApplicationModel::withoutTenantScope()
                ->where('id', $applicationId)
                ->lockForUpdate()
                ->first();
            if (!$lockedApp) {
                throw new DomainException(
                    "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                    'APPLICATION_NOT_FOUND',
                    null,
                    404
                );
            }

            if (!in_array($lockedApp->status, ['SUBMITTED', 'IN_EVALUATION', 'CONSOLIDATED'], true)) {
                throw new DomainException(
                    "Hồ sơ đang ở trạng thái [{$lockedApp->status}], không thể ban hành thông báo từ chối.",
                    'APPLICATION_NOT_READY_FOR_DECISION',
                    ['current_status' => $lockedApp->status],
                    422
                );
            }

            if (FinalDecisionModel::where('application_id', $applicationId)->where('status', 'ISSUED')->exists()) {
                throw new DomainException(
                    'Hồ sơ OCOP này đã có Quyết định chính thức trước đó.',
                    'ERR_DECISION_ALREADY_ISSUED',
                    null,
                    409
                );
            }

            $decisionModel = FinalDecisionModel::create([
                'id' => (string) Str::uuid(),
                'application_id' => $applicationId,
                'decision_number' => $dto->decisionNumber,
                'decision_date' => $dto->decisionDate,
                'final_classification' => 'REJECTED',
                'authority_reference' => $dto->authorityReference,
                'document_reference' => ['reason' => $dto->reason],
                'status' => 'ISSUED',
            ]);

            $lockedApp->update(['status' => 'REJECTED']);

            $this->auditService->log(
                action: 'OCOP_RESULT_REJECTED',
                entityType: 'FinalDecision',
                entityId: $decisionModel->id,
                after: [
                    'decision_number' => $decisionModel->decision_number,
                    'reason' => $dto->reason,
                ],
                cooperativeId: $lockedApp->cooperative_id
            );

            return $decisionModel->load('application');
        });
    }

    public function getDecision(string $applicationId): FinalDecisionModel
    {
        $decision = FinalDecisionModel::with([
            'application' => fn ($q) => $q->withoutTenantScope(),
        ])
            ->where('application_id', $applicationId)
            ->latest('decision_date')
            ->first();

        if (!$decision) {
            throw new DomainException(
                "Chưa có quyết định công nhận cho hồ sơ ID: {$applicationId}",
                'FINAL_DECISION_NOT_FOUND',
                null,
                404
            );
        }

        $this->assertApplicationTenantAccess($decision->application?->cooperative_id);

        return $decision;
    }

    public function listDecisions(array $filters = []): Collection
    {
        $query = FinalDecisionModel::with(['application.cooperative', 'application.product']);

        if ($this->tenantContext->hasTenant()) {
            $coopId = $this->tenantContext->getCooperativeId();
            $query->whereHas('application', fn ($q) => $q->withoutTenantScope()->where('cooperative_id', $coopId));
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['final_classification'])) {
            $query->where('final_classification', $filters['final_classification']);
        }

        return $query->orderBy('decision_date', 'desc')->get();
    }

    private function assertApplicationTenantAccess(?string $applicationCoopId): void
    {
        if ($this->tenantContext->hasTenant() && (!$applicationCoopId || $applicationCoopId !== $this->tenantContext->getCooperativeId())) {
            throw new DomainException(
                'Bạn không có quyền truy cập quyết định OCOP của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }
    }
}
