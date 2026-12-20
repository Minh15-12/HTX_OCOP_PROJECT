<?php

namespace Modules\Agriculture\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Agriculture\Application\Services\AgrochemicalCatalogService;
use Modules\Agriculture\Application\Services\FarmingLogService;
use Modules\Agriculture\Application\Services\IcsPolicyConfigService;
use Modules\Agriculture\Presentation\Http\Requests\CreateAgrochemicalVersionRequest;
use Modules\Agriculture\Presentation\Http\Requests\ImportPreviewAgrochemicalRequest;
use Modules\Agriculture\Presentation\Http\Requests\PromoteAgrochemicalIngredientRequest;
use Modules\Agriculture\Presentation\Http\Requests\StoreCompatibilityRuleRequest;
use Modules\Agriculture\Presentation\Http\Requests\UpdateAgrochemicalVersionRequest;
use Modules\Agriculture\Presentation\Http\Requests\UpdateCompatibilityRuleRequest;
use Modules\Agriculture\Presentation\Http\Requests\UpdateCooperativeIngredientRequest;
use Modules\Agriculture\Presentation\Http\Requests\UploadAgrochemicalVersionDocumentRequest;
use Modules\Agriculture\Presentation\Http\Requests\UpsertVersionIngredientRequest;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class AgrochemicalCatalogController extends BaseController
{
    public function __construct(
        private readonly AgrochemicalCatalogService $catalogService,
        private readonly IcsPolicyConfigService $icsPolicyService,
        private readonly FarmingLogService $farmingLogService,
        private readonly TenantContext $tenantContext
    ) {}

    public function bundle(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('FARMING_LOG.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền truy cập Kho tri thức nông dược', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        $bundle = $this->catalogService->getClientRulesBundle($coopId, $request->input('date'));
        $bundle['ics_policy'] = $this->icsPolicyService->getForCooperative($coopId)->toArray();

        return ApiResponse::success(
            data: $bundle,
            message: 'Lấy gói dữ liệu tri thức nông dược thành công'
        );
    }

    public function versions(): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('INVENTORY.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem phiên bản danh mục nông dược', status: 403);
        }

        return ApiResponse::success(
            data: $this->catalogService->listVersions(),
            message: 'Lấy danh sách phiên bản Thông tư BVTV thành công'
        );
    }

    public function ingredients(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('INVENTORY.READ') && !Gate::allows('OCOP_CRITERIA.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem danh mục hoạt chất BVTV', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        $status = $request->input('regulatory_status');

        if ($request->filled('version_id')) {
            $result = $this->catalogService->getIngredientsForVersion(
                versionId: (string) $request->input('version_id'),
                cooperativeId: $request->boolean('national_only', false) ? null : $coopId,
                statusFilter: $status,
                allowUnpublished: $this->isGlobalCatalogAdmin()
            );
            $version = $result['version'];
            $list = $result['ingredients'];
        } else {
            $date = $request->filled('date') ? Carbon::parse((string) $request->input('date')) : now();
            $version = $this->catalogService->resolveVersionForDate($date);
            $list = $this->catalogService->getIngredientsForDate($date, $coopId, $status);
        }

        return ApiResponse::success(
            data: $list,
            message: 'Lấy danh mục hoạt chất nông dược thành công',
            meta: [
                'catalog_version' => $version ? [
                    'id' => $version->id,
                    'version_code' => $version->version_code,
                    'legal_document_no' => $version->legal_document_no,
                    'name' => $version->name,
                    'effective_from' => $version->effective_from?->format('Y-m-d'),
                    'effective_to' => $version->effective_to?->format('Y-m-d'),
                    'status' => $version->status,
                    'source_url' => $version->source_url,
                ] : null,
            ]
        );
    }

    public function previewImport(ImportPreviewAgrochemicalRequest $request): JsonResponse
    {
        if (!$this->isGlobalCatalogAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị hệ thống hoặc Quản trị danh mục mới được nhập Thông tư mới', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        $preview = $this->catalogService->previewImport($request->input('ingredients', []), $coopId);

        return ApiResponse::success(
            data: $preview,
            message: 'Phân tích tác động danh mục mới thành công'
        );
    }

    public function createVersion(CreateAgrochemicalVersionRequest $request): JsonResponse
    {
        if (!$this->isGlobalCatalogAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị hệ thống hoặc Quản trị danh mục mới được tạo phiên bản Thông tư mới', status: 403);
        }

        $version = $this->catalogService->createDraftVersionWithIngredients(
            $request->validated(),
            $request->input('ingredients', []),
            auth()->id()
        );

        return ApiResponse::success(
            data: $version,
            message: 'Khởi tạo phiên bản danh mục nông dược thành công',
            status: 201
        );
    }

    public function publishVersion(string $id): JsonResponse
    {
        if (!$this->isGlobalCatalogAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị hệ thống hoặc Quản trị danh mục mới được phát hành phiên bản Thông tư mới', status: 403);
        }

        $published = $this->catalogService->publishVersion($id, auth()->id());

        return ApiResponse::success(
            data: $published,
            message: 'Phát hành phiên bản danh mục nông dược và kích hoạt quét kho vật tư thành công'
        );
    }

    public function updateVersion(string $id, UpdateAgrochemicalVersionRequest $request): JsonResponse
    {
        if (!$this->isGlobalCatalogAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị hệ thống hoặc Quản trị danh mục mới được cập nhật phiên bản Thông tư', status: 403);
        }

        $updated = $this->catalogService->updateDraftOrScheduledVersion($id, $request->validated(), auth()->id());

        return ApiResponse::success(
            data: $updated,
            message: 'Cập nhật phiên bản Thông tư BVTV thành công'
        );
    }

    public function deleteVersion(string $id): JsonResponse
    {
        if (!$this->isGlobalCatalogAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị hệ thống hoặc Quản trị danh mục mới được xóa bản nháp Thông tư', status: 403);
        }

        $result = $this->catalogService->deleteDraftVersion($id, auth()->id());

        return ApiResponse::success(
            data: $result,
            message: 'Đã xóa bản nháp phiên bản Thông tư thành công'
        );
    }

    public function upsertVersionIngredient(string $id, UpsertVersionIngredientRequest $request): JsonResponse
    {
        if (!$this->isGlobalCatalogAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị hệ thống hoặc Quản trị danh mục mới được chỉnh sửa hoạt chất trong bản nháp Thông tư', status: 403);
        }

        $saved = $this->catalogService->upsertDraftVersionIngredient($id, $request->validated(), auth()->id());

        return ApiResponse::success(
            data: $saved,
            message: 'Đã lưu hoạt chất vào bản nháp Thông tư thành công',
            status: 201
        );
    }

    public function deleteVersionIngredient(string $id, string $ingredientId): JsonResponse
    {
        if (!$this->isGlobalCatalogAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị hệ thống hoặc Quản trị danh mục mới được gỡ hoạt chất khỏi bản nháp Thông tư', status: 403);
        }

        $result = $this->catalogService->deleteDraftVersionIngredient($id, $ingredientId, auth()->id());

        return ApiResponse::success(
            data: $result,
            message: 'Đã gỡ hoạt chất khỏi bản nháp Thông tư thành công'
        );
    }

    public function uploadVersionDocument(string $id, UploadAgrochemicalVersionDocumentRequest $request): JsonResponse
    {
        if (!$this->isGlobalCatalogAdmin()) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị hệ thống hoặc Quản trị danh mục mới được đính kèm tệp Thông tư gốc', status: 403);
        }

        $updated = $this->catalogService->attachVersionDocument($id, $request->file('document'), auth()->id());

        return ApiResponse::success(
            data: $updated,
            message: 'Đã lưu tệp Thông tư gốc (kèm mã băm SHA-256) thành công'
        );
    }

    public function downloadVersionDocument(string $id)
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('OCOP_CRITERIA.READ') && !Gate::allows('INVENTORY.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền tải tệp Thông tư BVTV', status: 403);
        }

        return $this->catalogService->streamVersionDocument($id, $this->isGlobalCatalogAdmin());
    }

    public function versionDiff(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('FARMING_LOG.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem so sánh phiên bản Thông tư', status: 403);
        }

        $compareTo = $request->filled('compare_to') ? (string) $request->input('compare_to') : null;

        return ApiResponse::success(
            data: $this->catalogService->diffVersions($id, $compareTo),
            message: 'Lấy báo cáo so sánh phiên bản danh mục thành công'
        );
    }

    public function warehouseAudit(): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('INVENTORY.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem đối soát vật tư kho với Kho tri thức BVTV', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::success(
                data: [
                    'linked_materials_by_ingredient' => [],
                    'unlinked_pesticide_materials' => [],
                    'unlinked_count' => 0,
                    'linked_materials_count' => 0,
                    'restricted_materials_count' => 0,
                    'expiring_or_expired_batches_count' => 0,
                ],
                message: 'Không xác định HTX đang chọn'
            );
        }

        return ApiResponse::success(
            data: $this->catalogService->getWarehouseCatalogAudit($coopId),
            message: 'Lấy dữ liệu đối soát Kho Vật tư và Kho Tri thức BVTV thành công'
        );
    }

    public function updateIngredient(string $id, UpdateCooperativeIngredientRequest $request): JsonResponse
    {
        if (!$this->canManageCooperativeCatalog()) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền chỉnh sửa hoạt chất trong Từ điển riêng HTX', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::error('TENANT_REQUIRED', 'Không xác định được Hợp tác xã để cập nhật hoạt chất', status: 400);
        }

        $updated = $this->catalogService->updateCooperativeIngredient(
            $id,
            $request->validated(),
            $coopId,
            auth()->id()
        );

        return ApiResponse::success(
            data: $updated,
            message: 'Cập nhật hoạt chất Từ điển riêng HTX thành công'
        );
    }

    public function deactivateIngredient(string $id): JsonResponse
    {
        if (!$this->canManageCooperativeCatalog()) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền ngừng kích hoạt hoạt chất trong Từ điển riêng HTX', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::error('TENANT_REQUIRED', 'Không xác định được Hợp tác xã', status: 400);
        }

        $deactivated = $this->catalogService->deactivateCooperativeIngredient(
            $id,
            $coopId,
            auth()->id()
        );

        return ApiResponse::success(
            data: $deactivated,
            message: 'Đã ngừng kích hoạt (lưu trữ mềm) hoạt chất khỏi Từ điển riêng HTX'
        );
    }

    public function promoteIngredient(PromoteAgrochemicalIngredientRequest $request): JsonResponse
    {
        if (!$this->canManageCooperativeCatalog()) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền chuẩn hóa hoạt chất vào từ điển HTX', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::error('TENANT_REQUIRED', 'Không xác định được Hợp tác xã để lưu từ điển', status: 400);
        }

        $validated = $request->validated();
        $ingredient = $this->catalogService->promoteIngredientFromFieldLog(
            $validated,
            $coopId,
            auth()->id()
        );

        if (!empty($validated['farming_log_item_id'])) {
            $updatedLog = $this->farmingLogService->resolveExternalMaterialItem(
                itemId: (string) $validated['farming_log_item_id'],
                ingredient: $ingredient,
                cooperativeId: $coopId,
                actorId: auth()->id()
            );
            $ingredient->setAttribute('resolved_farming_log', [
                'id' => $updatedLog->id,
                'phi_days' => $updatedLog->phi_days,
                'compatibility_status' => $updatedLog->compatibility_status,
                'ics_risk_tier' => $updatedLog->ics_risk_tier,
            ]);
        }

        return ApiResponse::success(
            data: $ingredient,
            message: 'Đã chuẩn hóa hoạt chất và cập nhật đối soát nhật ký thành công',
            status: 201
        );
    }

    public function rules(): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('INVENTORY.READ') && !Gate::allows('OCOP_CRITERIA.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem quy tắc tương kỵ Tank-Mix', status: 403);
        }

        $coopId = $this->resolveCooperativeId();

        return ApiResponse::success(
            data: $this->catalogService->listRules($coopId),
            message: 'Lấy danh sách quy tắc tương kỵ Tank-Mix thành công'
        );
    }

    public function createRule(StoreCompatibilityRuleRequest $request): JsonResponse
    {
        if (!$this->canManageCooperativeCatalog()) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thêm quy tắc tương kỵ Tank-Mix', status: 403);
        }

        $coopId = $this->isGlobalCatalogAdmin() && $request->boolean('is_global', false)
            ? null
            : $this->resolveCooperativeId();

        $rule = $this->catalogService->createCustomRule($request->validated(), $coopId, auth()->id());

        return ApiResponse::success(
            data: $rule,
            message: 'Thêm quy tắc tương kỵ Tank-Mix thành công',
            status: 201
        );
    }

    public function toggleRule(string $id, UpdateCompatibilityRuleRequest $request): JsonResponse
    {
        if (!$this->canManageCooperativeCatalog()) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền cập nhật quy tắc tương kỵ Tank-Mix', status: 403);
        }

        $rule = $this->catalogService->updateRule(
            ruleId: $id,
            data: $request->validated(),
            cooperativeId: $this->resolveCooperativeId(),
            isGlobalAdmin: $this->isGlobalCatalogAdmin(),
            actorId: auth()->id()
        );

        return ApiResponse::success(
            data: $rule,
            message: 'Cập nhật quy tắc tương kỵ thành công'
        );
    }

    public function showIcsPolicy(): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('COOPERATIVE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem cấu hình ICS HTX', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        $data = $this->icsPolicyService->getForCooperative($coopId)->toArray();
        $data['false_positive_stats'] = $coopId ? $this->icsPolicyService->getFalsePositiveStats($coopId) : [];

        return ApiResponse::success(
            data: $data,
            message: 'Lấy cấu hình ngưỡng hậu kiểm ICS thành công'
        );
    }

    public function updateIcsPolicy(Request $request): JsonResponse
    {
        if (!$this->canManageCooperativeCatalog()) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền cập nhật cấu hình ngưỡng ICS của HTX', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::error('TENANT_REQUIRED', 'Không xác định được Hợp tác xã', status: 400);
        }

        $updated = $this->icsPolicyService->updateForCooperative($coopId, $request->all());
        $data = $updated->toArray();
        $data['false_positive_stats'] = $this->icsPolicyService->getFalsePositiveStats($coopId);

        return ApiResponse::success(
            data: $data,
            message: 'Cập nhật ngưỡng hậu kiểm ICS thành công'
        );
    }

    public function recalculatePendingIcs(): JsonResponse
    {
        if (!$this->canManageCooperativeCatalog()) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền chấm lại luồng hậu kiểm ICS của HTX', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::error('TENANT_REQUIRED', 'Không xác định được Hợp tác xã', status: 400);
        }

        $result = $this->icsPolicyService->recalculatePendingLogs($coopId);

        return ApiResponse::success(
            data: $result,
            message: "Đã chấm lại phân luồng cho {$result['recalculated_count']} nhật ký đang chờ hậu kiểm"
        );
    }

    public function icsPolicyHistory(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('COOPERATIVE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem lịch sử điều chỉnh Quy chế ICS', status: 403);
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::success(
                data: [],
                message: 'Không xác định Hợp tác xã đang chọn'
            );
        }

        $limit = (int) $request->query('limit', 20);

        return ApiResponse::success(
            data: $this->icsPolicyService->getHistoryForCooperative($coopId, $limit),
            message: 'Lấy lịch sử thay đổi Quy chế ICS thành công'
        );
    }

    private function resolveCooperativeId(): ?string
    {
        return $this->tenantContext->getCooperativeId() ?: auth()->user()?->cooperative_id;
    }

    private function isGlobalCatalogAdmin(): bool
    {
        $user = auth()->user();
        if (!$user instanceof UserModel) {
            return false;
        }

        // Phạm vi hiện tại: 1 HTX (Single-Cooperative Scope) — cho phép Chủ tịch HTX (HTX_OWNER)
        // đồng quản trị phiên bản Thông tư nông dược cùng SYSTEM_ADMIN / CRITERIA_ADMIN.
        return $user->hasRole('SYSTEM_ADMIN')
            || $user->hasRole('CRITERIA_ADMIN')
            || $user->hasRole('HTX_OWNER')
            || $user->hasRole('ADMIN');
    }

    private function canManageCooperativeCatalog(): bool
    {
        $user = auth()->user();
        if (!$user instanceof UserModel) {
            return false;
        }

        if ($user->hasRole('SYSTEM_ADMIN') || $user->hasRole('CRITERIA_ADMIN')) {
            return true;
        }

        return Gate::allows('AGRICULTURE.UPDATE')
            || $user->hasRole('HTX_OWNER')
            || $user->hasRole('HTX_DIRECTOR')
            || $user->hasRole('AGRICULTURE_OFFICER');
    }
}
