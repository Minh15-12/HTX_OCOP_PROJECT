<?php

namespace Modules\Ocop\Criteria\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Ocop\Criteria\Domain\Entities\CriteriaVersion;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\MandatoryConditionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;

class CriteriaRuleService
{
    public function __construct(
        private readonly CriteriaVersionService $versionService,
        private readonly AuditService $auditService
    ) {}

    // --- SCORING RULES ---

    public function listScoringRules(string $versionId): Collection
    {
        $version = $this->versionService->getVersionById($versionId);

        return ScoringRuleModel::where('criteria_version_id', $version->id)
            ->orderBy('priority')
            ->orderBy('rule_code')
            ->get();
    }

    public function createScoringRule(string $versionId, array $data): ScoringRuleModel
    {
        $version = $this->versionService->getVersionById($versionId);
        $this->assertVersionEditable($version);

        $exists = ScoringRuleModel::where('criteria_version_id', $version->id)
            ->where('rule_code', $data['rule_code'])
            ->exists();

        if ($exists) {
            throw new DomainException(
                "Mã quy tắc [{$data['rule_code']}] đã tồn tại trong phiên bản",
                'DUPLICATE_RULE_CODE',
                null,
                409
            );
        }

        $rule = ScoringRuleModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'rule_code' => $data['rule_code'],
            'rule_type' => $data['rule_type'],
            'configuration' => $data['configuration'] ?? [],
            'priority' => $data['priority'] ?? 0,
            'status' => $data['status'] ?? 'ACTIVE',
        ]);

        $this->auditService->log(
            action: 'SCORING_RULE_CREATED',
            entityType: 'ScoringRule',
            entityId: $rule->id,
            after: $rule->toArray()
        );

        return $rule;
    }

    public function updateScoringRule(string $id, array $data): ScoringRuleModel
    {
        $rule = ScoringRuleModel::with('version')->find($id);
        if (!$rule || !$rule->version) {
            throw new DomainException('Không tìm thấy quy tắc chấm điểm', 'SCORING_RULE_NOT_FOUND', null, 404);
        }

        $this->assertVersionEditable($rule->version);
        $before = $rule->toArray();

        $updates = array_filter($data, fn ($v) => $v !== null);
        if (!empty($updates)) {
            $rule->update($updates);

            $this->auditService->log(
                action: 'SCORING_RULE_UPDATED',
                entityType: 'ScoringRule',
                entityId: $rule->id,
                before: $before,
                after: $rule->toArray()
            );
        }

        return $rule->fresh();
    }

    public function deleteScoringRule(string $id): void
    {
        $rule = ScoringRuleModel::with('version')->find($id);
        if (!$rule || !$rule->version) {
            throw new DomainException('Không tìm thấy quy tắc chấm điểm', 'SCORING_RULE_NOT_FOUND', null, 404);
        }

        $this->assertVersionEditable($rule->version);
        $before = $rule->toArray();
        $rule->delete();

        $this->auditService->log(
            action: 'SCORING_RULE_DELETED',
            entityType: 'ScoringRule',
            entityId: $id,
            before: $before
        );
    }

    // --- MANDATORY CONDITIONS ---

    public function listMandatoryConditions(string $versionId): Collection
    {
        $version = $this->versionService->getVersionById($versionId);

        return MandatoryConditionModel::where('criteria_version_id', $version->id)
            ->orderBy('condition_code')
            ->get();
    }

    public function createMandatoryCondition(string $versionId, array $data): MandatoryConditionModel
    {
        $version = $this->versionService->getVersionById($versionId);
        $this->assertVersionEditable($version);

        $exists = MandatoryConditionModel::where('criteria_version_id', $version->id)
            ->where('condition_code', $data['condition_code'])
            ->exists();

        if ($exists) {
            throw new DomainException(
                "Mã điều kiện [{$data['condition_code']}] đã tồn tại trong phiên bản",
                'DUPLICATE_CONDITION_CODE',
                null,
                409
            );
        }

        $condition = MandatoryConditionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'condition_code' => $data['condition_code'],
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'condition_type' => $data['condition_type'] ?? 'STAR_LIMIT',
            'configuration' => $data['configuration'] ?? [],
            'blocking' => $data['blocking'] ?? true,
        ]);

        $this->auditService->log(
            action: 'MANDATORY_CONDITION_CREATED',
            entityType: 'MandatoryCondition',
            entityId: $condition->id,
            after: $condition->toArray()
        );

        return $condition;
    }

    public function updateMandatoryCondition(string $id, array $data): MandatoryConditionModel
    {
        $condition = MandatoryConditionModel::with('version')->find($id);
        if (!$condition || !$condition->version) {
            throw new DomainException('Không tìm thấy điều kiện bắt buộc', 'MANDATORY_CONDITION_NOT_FOUND', null, 404);
        }

        $this->assertVersionEditable($condition->version);
        $before = $condition->toArray();

        $updates = array_filter($data, fn ($v) => $v !== null);
        if (!empty($updates)) {
            $condition->update($updates);

            $this->auditService->log(
                action: 'MANDATORY_CONDITION_UPDATED',
                entityType: 'MandatoryCondition',
                entityId: $condition->id,
                before: $before,
                after: $condition->toArray()
            );
        }

        return $condition->fresh();
    }

    public function deleteMandatoryCondition(string $id): void
    {
        $condition = MandatoryConditionModel::with('version')->find($id);
        if (!$condition || !$condition->version) {
            throw new DomainException('Không tìm thấy điều kiện bắt buộc', 'MANDATORY_CONDITION_NOT_FOUND', null, 404);
        }

        $this->assertVersionEditable($condition->version);
        $before = $condition->toArray();
        $condition->delete();

        $this->auditService->log(
            action: 'MANDATORY_CONDITION_DELETED',
            entityType: 'MandatoryCondition',
            entityId: $id,
            before: $before
        );
    }

    private function assertVersionEditable(CriteriaVersionModel $version): void
    {
        (new CriteriaVersion(
            id: $version->id,
            versionCode: $version->version_code,
            name: $version->name,
            status: $version->status
        ))->assertEditable();
    }
}
