<?php

namespace Modules\Ocop\Criteria\Presentation\Http\Controllers;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Modules\Ocop\Criteria\Application\Services\CriteriaVersionService;
use Modules\Ocop\Criteria\Domain\Entities\CriteriaVersion;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;

class ScoringRuleController extends BaseController
{
    public function __construct(
        private readonly CriteriaVersionService $versionService
    ) {}

    public function index(string $versionId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem quy tắc chấm điểm', status: 403);
        }

        $rules = ScoringRuleModel::where('criteria_version_id', $versionId)
            ->orderBy('priority')
            ->orderBy('rule_code')
            ->get();

        return $this->success(data: $rules, message: 'Tải danh sách quy tắc chấm điểm thành công');
    }

    public function store(string $versionId, Request $request): JsonResponse
    {
        if (!\Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cấu hình quy tắc chấm điểm', status: 403);
        }

        $validated = $request->validate([
            'rule_code' => ['required', 'string', 'max:100'],
            'rule_type' => ['required', 'string', 'max:60'],
            'configuration' => ['nullable', 'array'],
            'priority' => ['nullable', 'integer', 'min:0'],
            'status' => ['nullable', 'string', 'max:20'],
        ]);

        $version = $this->versionService->getVersionById($versionId);
        (new CriteriaVersion(
            id: $version->id,
            versionCode: $version->version_code,
            name: $version->name,
            status: $version->status
        ))->assertEditable();

        $exists = ScoringRuleModel::where('criteria_version_id', $versionId)
            ->where('rule_code', $validated['rule_code'])
            ->exists();
        if ($exists) {
            throw new DomainException("Mã quy tắc [{$validated['rule_code']}] đã tồn tại trong phiên bản", 'DUPLICATE_RULE_CODE', null, 409);
        }

        $rule = ScoringRuleModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $versionId,
            'rule_code' => $validated['rule_code'],
            'rule_type' => $validated['rule_type'],
            'configuration' => $validated['configuration'] ?? [],
            'priority' => $validated['priority'] ?? 0,
            'status' => $validated['status'] ?? 'ACTIVE',
        ]);

        return $this->success(data: $rule, message: 'Tạo quy tắc chấm điểm thành công', status: 201);
    }

    public function update(string $id, Request $request): JsonResponse
    {
        if (!\Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật quy tắc chấm điểm', status: 403);
        }

        $rule = ScoringRuleModel::with('version')->find($id);
        if (!$rule) {
            return $this->error('NOT_FOUND', 'Không tìm thấy quy tắc chấm điểm', status: 404);
        }

        (new CriteriaVersion(
            id: $rule->version->id,
            versionCode: $rule->version->version_code,
            name: $rule->version->name,
            status: $rule->version->status
        ))->assertEditable();

        $validated = $request->validate([
            'rule_type' => ['sometimes', 'string', 'max:60'],
            'configuration' => ['sometimes', 'array'],
            'priority' => ['sometimes', 'integer', 'min:0'],
            'status' => ['sometimes', 'string', 'max:20'],
        ]);

        $rule->update(array_filter($validated, fn ($v) => $v !== null));

        return $this->success(data: $rule->fresh(), message: 'Cập nhật quy tắc chấm điểm thành công');
    }
}
