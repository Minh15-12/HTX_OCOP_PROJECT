<?php

namespace Modules\Ocop\Criteria\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Ocop\Criteria\Application\DTOs\CreateCriteriaVersionDTO;
use Modules\Ocop\Criteria\Application\DTOs\UpdateCriteriaVersionDTO;
use Modules\Ocop\Criteria\Domain\Entities\CriteriaVersion;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\MandatoryConditionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

class CriteriaVersionService
{
    public function __construct(
        private readonly AuditService $auditService
    ) {}

    public function listVersions(array $filters = [], int $perPage = 15, string $sort = '-created_at'): LengthAwarePaginator
    {
        $query = CriteriaVersionModel::query();

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('version_code', $likeOp, $search)
                    ->orWhere('name', $likeOp, $search);
            });
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['created_at', 'version_code', 'name', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('created_at', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getVersionById(string $id): CriteriaVersionModel
    {
        $version = CriteriaVersionModel::with([
            'groups.criteria.indicators',
            'scoringRules',
            'mandatoryConditions',
        ])->find($id);

        if (!$version) {
            throw new DomainException('Phiên bản bộ tiêu chí không tồn tại trong hệ thống', 'CRITERIA_VERSION_NOT_FOUND', null, 404);
        }

        return $version;
    }

    public function createVersion(CreateCriteriaVersionDTO $dto): CriteriaVersionModel
    {
        $exists = CriteriaVersionModel::where('version_code', $dto->versionCode)->exists();
        if ($exists) {
            throw new DomainException("Mã phiên bản tiêu chí [{$dto->versionCode}] đã tồn tại trong hệ thống", 'DUPLICATE_VERSION_CODE', null, 409);
        }

        $domainEntity = new CriteriaVersion(
            id: (string) Str::uuid(),
            versionCode: $dto->versionCode,
            name: $dto->name,
            effectiveFrom: $dto->effectiveFrom,
            effectiveTo: $dto->effectiveTo,
            sourceReference: $dto->sourceReference,
            status: 'DRAFT'
        );

        $version = CriteriaVersionModel::create([
            'id' => $domainEntity->id,
            'version_code' => $domainEntity->versionCode,
            'name' => $domainEntity->name,
            'effective_from' => $domainEntity->effectiveFrom,
            'effective_to' => $domainEntity->effectiveTo,
            'source_reference' => $domainEntity->sourceReference,
            'status' => $domainEntity->status,
        ]);

        $this->auditService->log(
            action: 'CRITERIA_VERSION_CREATED',
            entityType: 'CriteriaVersion',
            entityId: $version->id,
            after: $version->toArray()
        );

        return $version->load(['groups.criteria.indicators', 'scoringRules', 'mandatoryConditions']);
    }

    public function updateVersion(string $id, UpdateCriteriaVersionDTO $dto): CriteriaVersionModel
    {
        $version = $this->getVersionById($id);
        $before = $version->toArray();

        $domainEntity = new CriteriaVersion(
            id: $version->id,
            versionCode: $version->version_code,
            name: $version->name,
            effectiveFrom: $version->effective_from?->format('Y-m-d'),
            effectiveTo: $version->effective_to?->format('Y-m-d'),
            sourceReference: $version->source_reference,
            status: $version->status
        );

        // Invariant check: Published versions cannot be modified
        $domainEntity->assertEditable();

        $updates = [];
        if ($dto->name !== null) {
            $updates['name'] = $dto->name;
        }
        if ($dto->effectiveFrom !== null) {
            $updates['effective_from'] = $dto->effectiveFrom;
        }
        if ($dto->effectiveTo !== null) {
            $updates['effective_to'] = $dto->effectiveTo;
        }
        if ($dto->sourceReference !== null) {
            $updates['source_reference'] = $dto->sourceReference;
        }
        if ($dto->starThresholds !== null) {
            $updates['star_thresholds'] = $dto->starThresholds;
        }

        if ($dto->productGroupCode !== null) {
            $updates['product_group_code'] = $dto->productGroupCode;
        }

        if (!empty($updates)) {
            $version->update($updates);

            $this->auditService->log(
                action: 'CRITERIA_VERSION_UPDATED',
                entityType: 'CriteriaVersion',
                entityId: $version->id,
                before: $before,
                after: $version->toArray()
            );
        }

        return $version->fresh(['groups.criteria.indicators', 'scoringRules', 'mandatoryConditions']);
    }

    public function publishVersion(string $id): CriteriaVersionModel
    {
        $version = $this->getVersionById($id);

        $domainEntity = new CriteriaVersion(
            id: $version->id,
            versionCode: $version->version_code,
            name: $version->name,
            effectiveFrom: $version->effective_from?->format('Y-m-d'),
            effectiveTo: $version->effective_to?->format('Y-m-d'),
            sourceReference: $version->source_reference,
            status: $version->status
        );

        // Sum max_score of all indicators across all criteria and groups
        $totalScore = 0.0;
        foreach ($version->groups as $group) {
            foreach ($group->criteria as $criterion) {
                foreach ($criterion->indicators as $indicator) {
                    $totalScore += (float) $indicator->max_score;
                }
            }
        }

        // Domain publish validation (checks draft status + totalScore == 100.00)
        $domainEntity->publish($totalScore);

        $version->update([
            'status' => $domainEntity->status,
        ]);

        $this->auditService->log(
            action: 'CRITERIA_VERSION_PUBLISHED',
            entityType: 'CriteriaVersion',
            entityId: $version->id,
            after: $version->toArray()
        );

        return $version->fresh(['groups.criteria.indicators', 'scoringRules', 'mandatoryConditions']);
    }

    public function archiveVersion(string $id): CriteriaVersionModel
    {
        $version = $this->getVersionById($id);

        if ($version->status !== 'PUBLISHED') {
            throw new DomainException(
                'Chỉ có thể lưu trữ phiên bản ở trạng thái PUBLISHED',
                'CRITERIA_VERSION_CANNOT_ARCHIVE',
                null,
                400
            );
        }

        $before = $version->toArray();
        $version->update(['status' => 'ARCHIVED']);

        $this->auditService->log(
            action: 'CRITERIA_VERSION_ARCHIVED',
            entityType: 'CriteriaVersion',
            entityId: $version->id,
            before: $before,
            after: $version->toArray()
        );

        return $version->fresh(['groups.criteria.indicators', 'scoringRules', 'mandatoryConditions']);
    }

    public function deleteVersion(string $id): void
    {
        $version = $this->getVersionById($id);

        $domainEntity = new CriteriaVersion(
            id: $version->id,
            versionCode: $version->version_code,
            name: $version->name,
            status: $version->status
        );
        $domainEntity->assertEditable();

        $hasApplication = OcopApplicationModel::where('criteria_version_id', $version->id)->exists();
        if ($hasApplication) {
            throw new DomainException(
                'Không thể xóa phiên bản này vì đã có hồ sơ OCOP tham chiếu',
                'CRITERIA_VERSION_HAS_APPLICATIONS',
                null,
                409
            );
        }

        DB::transaction(function () use ($version) {
            foreach ($version->groups as $group) {
                foreach ($group->criteria as $criterion) {
                    IndicatorModel::where('criterion_id', $criterion->id)->delete();
                }
                CriterionModel::where('criteria_group_id', $group->id)->delete();
            }
            CriteriaGroupModel::where('criteria_version_id', $version->id)->delete();
            $version->delete();
        });

        $this->auditService->log(
            action: 'CRITERIA_VERSION_DELETED',
            entityType: 'CriteriaVersion',
            entityId: $version->id,
            before: ['id' => $version->id, 'version_code' => $version->version_code, 'status' => $version->status],
            after: null
        );
    }

    public function cloneVersion(
        string $sourceId,
        string $versionCode,
        string $name,
        ?string $effectiveFrom = null,
        ?string $effectiveTo = null,
        mixed $sourceReference = null
    ): CriteriaVersionModel {
        $source = $this->getVersionById($sourceId);

        if (CriteriaVersionModel::where('version_code', $versionCode)->exists()) {
            throw new DomainException("Mã phiên bản tiêu chí [{$versionCode}] đã tồn tại trong hệ thống", 'DUPLICATE_VERSION_CODE', null, 409);
        }

        $cloned = DB::transaction(function () use ($source, $versionCode, $name, $effectiveFrom, $effectiveTo, $sourceReference) {
            $newVersion = CriteriaVersionModel::create([
                'id' => (string) Str::uuid(),
                'version_code' => $versionCode,
                'name' => $name,
                'effective_from' => $effectiveFrom ?? now()->toDateString(),
                'effective_to' => $effectiveTo,
                'source_reference' => $sourceReference ?? $source->source_reference,
                'star_thresholds' => $source->star_thresholds,
                'evidence_checklist_schema' => $source->evidence_checklist_schema,
                'status' => 'DRAFT',
                'product_group_code' => $source->product_group_code,
            ]);

            foreach ($source->groups as $group) {
                $newGroup = CriteriaGroupModel::create([
                    'id' => (string) Str::uuid(),
                    'criteria_version_id' => $newVersion->id,
                    'code' => $group->code,
                    'name' => $group->name,
                    'description' => $group->description,
                    'display_order' => $group->display_order,
                ]);

                foreach ($group->criteria as $criterion) {
                    $newCriterion = CriterionModel::create([
                        'id' => (string) Str::uuid(),
                        'criteria_group_id' => $newGroup->id,
                        'code' => $criterion->code,
                        'name' => $criterion->name,
                        'description' => $criterion->description,
                        'max_score' => $criterion->max_score,
                        'mandatory' => $criterion->mandatory,
                        'display_order' => $criterion->display_order,
                    ]);

                    foreach ($criterion->indicators as $indicator) {
                        IndicatorModel::create([
                            'id' => (string) Str::uuid(),
                            'criterion_id' => $newCriterion->id,
                            'code' => $indicator->code,
                            'metric_key' => $indicator->metric_key,
                            'name' => $indicator->name,
                            'description' => $indicator->description,
                            'max_score' => $indicator->max_score,
                            'mandatory' => $indicator->mandatory,
                            'evidence_requirement' => $indicator->evidence_requirement,
                            'scoring_options' => $indicator->scoring_options,
                            'required_evidence_tags' => $indicator->required_evidence_tags,
                            'display_order' => $indicator->display_order,
                        ]);
                    }
                }
            }

            foreach ($source->scoringRules as $rule) {
                ScoringRuleModel::create([
                    'id' => (string) Str::uuid(),
                    'criteria_version_id' => $newVersion->id,
                    'rule_code' => $rule->rule_code,
                    'rule_type' => $rule->rule_type,
                    'configuration' => $rule->configuration,
                    'priority' => $rule->priority,
                    'status' => $rule->status,
                ]);
            }

            foreach ($source->mandatoryConditions as $cond) {
                MandatoryConditionModel::create([
                    'id' => (string) Str::uuid(),
                    'criteria_version_id' => $newVersion->id,
                    'condition_code' => $cond->condition_code,
                    'name' => $cond->name,
                    'description' => $cond->description,
                    'condition_type' => $cond->condition_type,
                    'configuration' => $cond->configuration,
                    'blocking' => $cond->blocking,
                ]);
            }

            return $newVersion;
        });

        $this->auditService->log(
            action: 'CRITERIA_VERSION_CLONED',
            entityType: 'CriteriaVersion',
            entityId: $cloned->id,
            before: ['source_version_id' => $source->id, 'source_version_code' => $source->version_code],
            after: $cloned->toArray()
        );

        return $cloned->load(['groups.criteria.indicators', 'scoringRules', 'mandatoryConditions']);
    }

    public function archiveVersion(string $id): CriteriaVersionModel
    {
        $version = $this->getVersionById($id);
        $before = $version->toArray();

        $domainEntity = new CriteriaVersion(
            id: $version->id,
            versionCode: $version->version_code,
            name: $version->name,
            effectiveFrom: $version->effective_from?->format('Y-m-d'),
            effectiveTo: $version->effective_to?->format('Y-m-d'),
            sourceReference: $version->source_reference,
            status: $version->status
        );

        $domainEntity->archive();

        $version->update(['status' => $domainEntity->status]);

        $this->auditService->log(
            action: 'CRITERIA_VERSION_ARCHIVED',
            entityType: 'CriteriaVersion',
            entityId: $version->id,
            before: $before,
            after: $version->toArray()
        );

        return $version->fresh(['groups.criteria.indicators', 'scoringRules', 'mandatoryConditions']);
    }

    public function deleteVersion(string $id): void
    {
        $version = $this->getVersionById($id);

        $domainEntity = new CriteriaVersion(
            id: $version->id,
            versionCode: $version->version_code,
            name: $version->name,
            effectiveFrom: $version->effective_from?->format('Y-m-d'),
            effectiveTo: $version->effective_to?->format('Y-m-d'),
            sourceReference: $version->source_reference,
            status: $version->status
        );

        $domainEntity->assertDeletable();

        $hasApplications = OcopApplicationModel::withoutTenantScope()
            ->where('criteria_version_id', $version->id)
            ->exists();

        if ($hasApplications) {
            throw new DomainException(
                'Không thể xóa phiên bản bộ tiêu chí vì đã có hồ sơ OCOP tham chiếu',
                'CRITERIA_VERSION_IN_USE',
                null,
                409
            );
        }

        $before = $version->toArray();

        DB::transaction(function () use ($version) {
            foreach ($version->groups as $group) {
                foreach ($group->criteria as $criterion) {
                    $criterion->indicators()->delete();
                }
                $group->criteria()->delete();
            }
            $version->groups()->delete();
            $version->scoringRules()->delete();
            $version->mandatoryConditions()->delete();
            $version->delete();
        });

        $this->auditService->log(
            action: 'CRITERIA_VERSION_DELETED',
            entityType: 'CriteriaVersion',
            entityId: $id,
            before: $before
        );
    }
}
