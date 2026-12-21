<?php

namespace Modules\Ocop\Dossier\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Application\DTOs\SaveSelfAssessmentDTO;
use Modules\Ocop\Dossier\Domain\Entities\OcopApplication;
use Modules\Ocop\Dossier\Domain\Entities\SelfAssessment;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\SelfAssessmentModel;

class SelfAssessmentService
{
    public function __construct(
        private readonly OcopApplicationService $applicationService,
        private readonly AuditService $auditService
    ) {}

    public function listSelfAssessments(string $applicationId): Collection
    {
        $app = $this->applicationService->getApplicationById($applicationId);

        return SelfAssessmentModel::with('indicator')
            ->where('application_id', $app->id)
            ->get();
    }

    public function saveSelfAssessment(string $applicationId, SaveSelfAssessmentDTO $dto): SelfAssessmentModel
    {
        $app = $this->applicationService->getApplicationById($applicationId);

        if (Str::isUuid($dto->indicatorId)) {
            $indicator = IndicatorModel::find($dto->indicatorId);
        } else {
            $indicatorQuery = IndicatorModel::query()->where('code', $dto->indicatorId);
            if ($app->criteria_version_id) {
                $indicatorQuery->whereHas('criterion.group', function ($q) use ($app) {
                    $q->where('criteria_version_id', $app->criteria_version_id);
                });
            }
            $indicator = $indicatorQuery->first();
        }
        if (!$indicator) {
            throw new DomainException('Chỉ tiêu không tồn tại trong phiên bản tiêu chí của hồ sơ', 'INDICATOR_NOT_FOUND', null, 404);
        }

        $indicator->loadMissing('criterion.group');
        $indicatorVersionId = $indicator->criterion?->group?->criteria_version_id;
        if ($indicatorVersionId && $indicatorVersionId !== $app->criteria_version_id) {
            throw new DomainException(
                "Chỉ tiêu [{$indicator->code}] không thuộc phiên bản bộ tiêu chí của hồ sơ OCOP hiện tại.",
                'ERR_INDICATOR_VERSION_MISMATCH',
                ['indicator_code' => $indicator->code],
                422
            );
        }

        return DB::transaction(function () use ($app, $indicator, $dto) {
            $lockedApp = OcopApplicationModel::withoutTenantScope()
                ->where('id', $app->id)
                ->where('cooperative_id', $app->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedApp) {
                throw new DomainException('Hồ sơ OCOP không tồn tại trong hệ thống', 'APPLICATION_NOT_FOUND', null, 404);
            }

            $domainApp = new OcopApplication(
                id: $lockedApp->id,
                cooperativeId: $lockedApp->cooperative_id,
                productId: $lockedApp->product_id,
                criteriaVersionId: $lockedApp->criteria_version_id,
                applicationNumber: $lockedApp->application_number,
                applicationType: $lockedApp->application_type,
                status: $lockedApp->status
            );
            $domainApp->assertEditable();

            $existing = SelfAssessmentModel::where('application_id', $lockedApp->id)
                ->where('indicator_id', $indicator->id)
                ->lockForUpdate()
                ->first();

            $domainEntity = new SelfAssessment(
                id: $existing ? $existing->id : (string) Str::uuid(),
                applicationId: $lockedApp->id,
                indicatorId: $indicator->id,
                score: $dto->score,
                maxScore: (float) $indicator->max_score,
                explanation: $dto->explanation,
                status: 'COMPLETED'
            );

            if ($existing) {
                $existing->update([
                    'score' => $domainEntity->score,
                    'explanation' => $domainEntity->explanation,
                    'status' => $domainEntity->status,
                ]);
                $record = $existing;
            } else {
                $record = SelfAssessmentModel::create([
                    'id' => $domainEntity->id,
                    'application_id' => $lockedApp->id,
                    'indicator_id' => $indicator->id,
                    'score' => $domainEntity->score,
                    'explanation' => $domainEntity->explanation,
                    'status' => $domainEntity->status,
                ]);
            }

            // Update application status to SELF_ASSESSING if currently DRAFT
            if ($lockedApp->status === 'DRAFT') {
                $domainApp->markSelfAssessing();
                $lockedApp->update(['status' => $domainApp->status]);
            }

            $this->auditService->log(
                action: 'SELF_ASSESSMENT_SAVED',
                entityType: 'SelfAssessment',
                entityId: $record->id,
                after: $record->toArray(),
                cooperativeId: $lockedApp->cooperative_id
            );

            return $record->load('indicator');
        });
    }
}
