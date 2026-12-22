<?php

namespace Modules\Ocop\Criteria\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaFrameworkModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

/**
 * Quản trị Bộ tiêu chí tổng thể OCOP (cấp Quyết định Nhà nước, VD: QĐ 148/QĐ-TTg, QĐ 1489/QĐ-TTg).
 * Mỗi Framework gom nhóm tối đa nhiều bộ sản phẩm chi tiết (`criteria_versions`) theo `product_group_code`.
 */
class CriteriaFrameworkService
{
    public const VALID_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];

    public function __construct(
        private readonly AuditService $auditService,
        private readonly CriteriaVersionService $versionService
    ) {}

    public function listFrameworks(array $filters = [], int $perPage = 50): LengthAwarePaginator
    {
        $query = CriteriaFrameworkModel::query()
            ->with(['versions' => function ($q) {
                $q->select([
                    'id',
                    'framework_id',
                    'version_code',
                    'name',
                    'product_group_code',
                    'status',
                    'effective_from',
                    'effective_to',
                    'created_at',
                    'updated_at',
                ])
                    ->with(['groups.criteria.indicators:id,criterion_id,max_score'])
                    ->orderBy('product_group_code')
                    ->orderBy('version_code');
            }]);

        if (!empty($filters['status'])) {
            $query->where('status', strtoupper((string) $filters['status']));
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim((string) $filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('code', $likeOp, $search)
                    ->orWhere('name', $likeOp, $search)
                    ->orWhere('legal_document_number', $likeOp, $search);
            });
        }

        return $query
            ->orderByRaw("CASE status WHEN 'PUBLISHED' THEN 0 WHEN 'DRAFT' THEN 1 ELSE 2 END")
            ->orderByDesc('effective_from')
            ->orderByDesc('created_at')
            ->paginate(min(max($perPage, 1), 100));
    }

    public function getFrameworkById(string $id): CriteriaFrameworkModel
    {
        $framework = CriteriaFrameworkModel::with([
            'versions' => function ($q) {
                $q->with(['groups.criteria.indicators:id,criterion_id,max_score'])
                    ->orderBy('product_group_code')
                    ->orderBy('version_code');
            },
        ])->find($id);

        if (!$framework) {
            throw new DomainException('Bộ tiêu chí tổng thể không tồn tại trong hệ thống', 'CRITERIA_FRAMEWORK_NOT_FOUND', null, 404);
        }

        return $framework;
    }

    public function createFramework(array $data): CriteriaFrameworkModel
    {
        $code = trim((string) ($data['code'] ?? ''));
        if ($code === '') {
            throw new DomainException('Mã bộ tiêu chí tổng thể không được để trống', 'INVALID_FRAMEWORK_CODE', null, 422);
        }

        if (CriteriaFrameworkModel::where('code', $code)->exists()) {
            throw new DomainException("Mã bộ tiêu chí tổng thể [{$code}] đã tồn tại trong hệ thống", 'DUPLICATE_FRAMEWORK_CODE', null, 409);
        }

        $framework = CriteriaFrameworkModel::create([
            'id' => (string) Str::uuid(),
            'code' => $code,
            'name' => trim((string) ($data['name'] ?? '')),
            'legal_document_number' => isset($data['legal_document_number']) && trim((string) $data['legal_document_number']) !== ''
                ? trim((string) $data['legal_document_number'])
                : null,
            'description' => isset($data['description']) && trim((string) $data['description']) !== ''
                ? trim((string) $data['description'])
                : null,
            'effective_from' => $data['effective_from'] ?? null,
            'effective_to' => $data['effective_to'] ?? null,
            'status' => 'DRAFT',
            'source_reference' => isset($data['source_reference']) && is_array($data['source_reference'])
                ? $data['source_reference']
                : null,
        ]);

        $this->auditService->log(
            action: 'CRITERIA_FRAMEWORK_CREATED',
            entityType: 'CriteriaFramework',
            entityId: $framework->id,
            after: $framework->toArray()
        );

        return $this->getFrameworkById($framework->id);
    }

    public function updateFramework(string $id, array $data): CriteriaFrameworkModel
    {
        $framework = $this->getFrameworkById($id);
        $before = $framework->toArray();

        $updates = [];
        if (array_key_exists('name', $data) && $data['name'] !== null) {
            $updates['name'] = trim((string) $data['name']);
        }
        if (array_key_exists('legal_document_number', $data)) {
            $val = trim((string) ($data['legal_document_number'] ?? ''));
            $updates['legal_document_number'] = $val !== '' ? $val : null;
        }
        if (array_key_exists('description', $data)) {
            $val = trim((string) ($data['description'] ?? ''));
            $updates['description'] = $val !== '' ? $val : null;
        }
        if (array_key_exists('effective_from', $data)) {
            $updates['effective_from'] = $data['effective_from'] ?: null;
        }
        if (array_key_exists('effective_to', $data)) {
            $updates['effective_to'] = $data['effective_to'] ?: null;
        }

        if (!empty($updates)) {
            $framework->update($updates);
            $this->auditService->log(
                action: 'CRITERIA_FRAMEWORK_UPDATED',
                entityType: 'CriteriaFramework',
                entityId: $framework->id,
                before: $before,
                after: $framework->toArray()
            );
        }

        return $this->getFrameworkById($framework->id);
    }

    /**
     * Phát hành Bộ tiêu chí tổng thể.
     * Khi `$publishReadyDrafts = true`, tự động phát hành tất cả các bản nháp con có tổng điểm đúng 100.0đ.
     *
     * @return array{framework: CriteriaFrameworkModel, published_version_codes: array<int, string>, skipped_drafts: array<int, array{version_code: string, reason: string}>}
     */
    public function publishFramework(string $id, bool $publishReadyDrafts = true): array
    {
        $framework = $this->getFrameworkById($id);
        if ($framework->status === 'ARCHIVED') {
            throw new DomainException('Không thể phát hành lại bộ tiêu chí tổng thể đã lưu trữ', 'CRITERIA_FRAMEWORK_ARCHIVED', null, 409);
        }

        $publishedCodes = [];
        $skippedDrafts = [];

        DB::transaction(function () use ($framework, $publishReadyDrafts, &$publishedCodes, &$skippedDrafts) {
            $versions = CriteriaVersionModel::with(['groups.criteria.indicators'])
                ->where('framework_id', $framework->id)
                ->get();

            if ($publishReadyDrafts) {
                foreach ($versions as $ver) {
                    if ($ver->status !== 'DRAFT') {
                        continue;
                    }
                    $score = $this->calculateVersionTotalScore($ver);
                    if (abs($score - 100.0) <= 0.001) {
                        $this->versionService->publishVersion($ver->id);
                        $publishedCodes[] = $ver->version_code;
                    } else {
                        $skippedDrafts[] = [
                            'version_code' => $ver->version_code,
                            'reason' => 'Tổng điểm hiện là '.number_format($score, 1).'đ (chưa đủ 100.0đ)',
                        ];
                    }
                }
            }

            $publishedCount = CriteriaVersionModel::where('framework_id', $framework->id)
                ->whereIn('status', ['PUBLISHED', 'ACTIVE'])
                ->count();

            if ($publishedCount === 0) {
                throw new DomainException(
                    'Chưa có bộ sản phẩm nào đủ 100.0đ hoặc đã phát hành trong bộ tiêu chí tổng thể này.',
                    'CRITERIA_FRAMEWORK_NO_PUBLISHED_VERSIONS',
                    null,
                    422
                );
            }

            $framework->update(['status' => 'PUBLISHED']);
        });

        $this->auditService->log(
            action: 'CRITERIA_FRAMEWORK_PUBLISHED',
            entityType: 'CriteriaFramework',
            entityId: $framework->id,
            after: [
                'code' => $framework->code,
                'status' => 'PUBLISHED',
                'published_version_codes' => $publishedCodes,
                'skipped_draft_count' => count($skippedDrafts),
            ]
        );

        return [
            'framework' => $this->getFrameworkById($framework->id),
            'published_version_codes' => $publishedCodes,
            'skipped_drafts' => $skippedDrafts,
        ];
    }

    /**
     * Lưu trữ Bộ tiêu chí tổng thể và tất cả các bộ sản phẩm đang phát hành bên trong (không xóa dữ liệu hồ sơ cũ).
     */
    public function archiveFramework(string $id): CriteriaFrameworkModel
    {
        $framework = $this->getFrameworkById($id);
        if ($framework->status === 'ARCHIVED') {
            throw new DomainException('Bộ tiêu chí tổng thể này đã được lưu trữ trước đó', 'CRITERIA_FRAMEWORK_ALREADY_ARCHIVED', null, 409);
        }

        $archivedVersionCodes = [];
        DB::transaction(function () use ($framework, &$archivedVersionCodes) {
            $publishedVersions = CriteriaVersionModel::where('framework_id', $framework->id)
                ->whereIn('status', ['PUBLISHED', 'ACTIVE'])
                ->get();

            foreach ($publishedVersions as $ver) {
                $this->versionService->archiveVersion($ver->id);
                $archivedVersionCodes[] = $ver->version_code;
            }

            $framework->update(['status' => 'ARCHIVED']);
        });

        $this->auditService->log(
            action: 'CRITERIA_FRAMEWORK_ARCHIVED',
            entityType: 'CriteriaFramework',
            entityId: $framework->id,
            after: [
                'code' => $framework->code,
                'status' => 'ARCHIVED',
                'archived_version_codes' => $archivedVersionCodes,
            ]
        );

        return $this->getFrameworkById($framework->id);
    }

    /**
     * Xóa Bộ tiêu chí tổng thể ở trạng thái nháp nếu chưa có phiên bản nào phát hành/lưu trữ hoặc gắn hồ sơ OCOP.
     */
    public function deleteFramework(string $id): void
    {
        $framework = $this->getFrameworkById($id);

        $versions = CriteriaVersionModel::where('framework_id', $framework->id)->get();
        $hasImmutableVersion = $versions->contains(fn (CriteriaVersionModel $v) => $v->status !== 'DRAFT');
        if ($framework->status !== 'DRAFT' || $hasImmutableVersion) {
            throw new DomainException(
                'Chỉ được xóa bộ tiêu chí tổng thể ở trạng thái bản nháp và chưa có bộ sản phẩm nào đã phát hành/lưu trữ. Hãy dùng chức năng Lưu trữ.',
                'CRITERIA_FRAMEWORK_NOT_DELETABLE',
                null,
                409
            );
        }

        $versionIds = $versions->pluck('id')->all();
        if (!empty($versionIds) && OcopApplicationModel::withoutTenantScope()->whereIn('criteria_version_id', $versionIds)->exists()) {
            throw new DomainException(
                'Bộ tiêu chí tổng thể đã có hồ sơ OCOP tham chiếu nên không thể xóa.',
                'CRITERIA_FRAMEWORK_IN_USE',
                null,
                409
            );
        }

        $snapshot = $framework->toArray();

        DB::transaction(function () use ($framework, $versions) {
            foreach ($versions as $ver) {
                $this->versionService->deleteVersion($ver->id);
            }
            $framework->delete();
        });

        $this->auditService->log(
            action: 'CRITERIA_FRAMEWORK_DELETED',
            entityType: 'CriteriaFramework',
            entityId: $id,
            before: $snapshot
        );
    }

    private function calculateVersionTotalScore(CriteriaVersionModel $version): float
    {
        $sum = 0.0;
        foreach ($version->groups as $group) {
            foreach ($group->criteria as $criterion) {
                foreach ($criterion->indicators as $indicator) {
                    $sum += (float) $indicator->max_score;
                }
            }
        }

        return round($sum, 2);
    }
}
