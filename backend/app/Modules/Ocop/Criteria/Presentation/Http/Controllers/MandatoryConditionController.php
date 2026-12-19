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
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\MandatoryConditionModel;

class MandatoryConditionController extends BaseController
{
    public function __construct(
        private readonly CriteriaVersionService $versionService
    ) {}

    public function index(string $versionId): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem điều kiện bắt buộc', status: 403);
        }

        $conditions = MandatoryConditionModel::where('criteria_version_id', $versionId)
            ->orderBy('condition_code')
            ->get();

        return $this->success(data: $conditions, message: 'Tải danh sách điều kiện bắt buộc thành công');
    }

    public function store(string $versionId, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cấu hình điều kiện bắt buộc', status: 403);
        }

        $validated = $request->validate([
            'condition_code' => ['required', 'string', 'max:100'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'condition_type' => ['nullable', 'string', 'max:60'],
            'configuration' => ['nullable', 'array'],
            'blocking' => ['nullable', 'boolean'],
        ]);

        $version = $this->versionService->getVersionById($versionId);
        (new CriteriaVersion(
            id: $version->id,
            versionCode: $version->version_code,
            name: $version->name,
            status: $version->status
        ))->assertEditable();

        $exists = MandatoryConditionModel::where('criteria_version_id', $versionId)
            ->where('condition_code', $validated['condition_code'])
            ->exists();
        if ($exists) {
            throw new DomainException("Mã điều kiện [{$validated['condition_code']}] đã tồn tại trong phiên bản", 'DUPLICATE_CONDITION_CODE', null, 409);
        }

        $condition = MandatoryConditionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $versionId,
            'condition_code' => $validated['condition_code'],
            'name' => $validated['name'],
            'description' => $validated['description'] ?? null,
            'condition_type' => $validated['condition_type'] ?? 'STAR_LIMIT',
            'configuration' => $validated['configuration'] ?? [],
            'blocking' => $validated['blocking'] ?? true,
        ]);

        return $this->success(data: $condition, message: 'Tạo điều kiện bắt buộc thành công', status: 201);
    }

    public function update(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_CRITERIA.MANAGE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật điều kiện bắt buộc', status: 403);
        }

        $condition = MandatoryConditionModel::with('version')->find($id);
        if (!$condition) {
            return $this->error('NOT_FOUND', 'Không tìm thấy điều kiện bắt buộc', status: 404);
        }

        (new CriteriaVersion(
            id: $condition->version->id,
            versionCode: $condition->version->version_code,
            name: $condition->version->name,
            status: $condition->version->status
        ))->assertEditable();

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'condition_type' => ['sometimes', 'string', 'max:60'],
            'configuration' => ['sometimes', 'array'],
            'blocking' => ['sometimes', 'boolean'],
        ]);

        $condition->update(array_filter($validated, fn ($v) => $v !== null));

        return $this->success(data: $condition->fresh(), message: 'Cập nhật điều kiện bắt buộc thành công');
    }
}
