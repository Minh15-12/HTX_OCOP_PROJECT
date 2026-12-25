<?php

namespace Modules\Agriculture\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Agriculture\Application\Services\TankMixRecipeService;
use Modules\Agriculture\Presentation\Http\Requests\StoreTankMixRecipeRequest;
use Modules\Agriculture\Presentation\Http\Resources\TankMixRecipeResource;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class TankMixRecipeController extends BaseController
{
    public function __construct(
        private readonly TankMixRecipeService $recipeService,
        private readonly TenantContext $tenantContext
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!$this->canViewRecipes()) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Bạn không có quyền xem Sổ tay Công thức Phối trộn chuẩn của HTX',
                status: 403
            );
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::success(data: [], message: 'Không xác định Hợp tác xã đang chọn');
        }

        $recipes = $this->recipeService->listForCooperative(
            cooperativeId: $coopId,
            status: $request->filled('status') ? (string) $request->input('status') : null,
            search: $request->filled('search') ? (string) $request->input('search') : null
        );

        return ApiResponse::success(
            data: TankMixRecipeResource::collection($recipes),
            message: 'Lấy Sổ tay Công thức Phối trộn chuẩn HTX thành công'
        );
    }

    public function store(StoreTankMixRecipeRequest $request): JsonResponse
    {
        if (!$this->canManageRecipes()) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Chỉ Kỹ sư nông nghiệp hoặc Ban điều hành HTX mới được lưu Công thức Phối trộn chuẩn',
                status: 403
            );
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::error('TENANT_REQUIRED', 'Không xác định Hợp tác xã hiện tại', status: 422);
        }

        $recipe = $this->recipeService->createRecipe($coopId, $request->validated(), auth()->id());

        return ApiResponse::success(
            data: new TankMixRecipeResource($recipe),
            message: "Đã lưu Công thức Chuẩn HTX ({$recipe->recipe_code}) thành công",
            status: 201
        );
    }

    public function archive(string $id): JsonResponse
    {
        if (!$this->canManageRecipes()) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Chỉ Kỹ sư nông nghiệp hoặc Ban điều hành HTX mới được thu hồi / lưu trữ công thức chuẩn',
                status: 403
            );
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::error('TENANT_REQUIRED', 'Không xác định Hợp tác xã hiện tại', status: 422);
        }

        $recipe = $this->recipeService->archiveRecipe($coopId, $id, auth()->id());

        return ApiResponse::success(
            data: new TankMixRecipeResource($recipe),
            message: "Đã thu hồi / lưu trữ công thức {$recipe->recipe_code} thành công"
        );
    }

    public function restore(string $id): JsonResponse
    {
        if (!$this->canManageRecipes()) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Chỉ Kỹ sư nông nghiệp hoặc Ban điều hành HTX mới được khôi phục công thức chuẩn',
                status: 403
            );
        }

        $coopId = $this->resolveCooperativeId();
        if (!$coopId) {
            return ApiResponse::error('TENANT_REQUIRED', 'Không xác định Hợp tác xã hiện tại', status: 422);
        }

        $recipe = $this->recipeService->restoreRecipe($coopId, $id, auth()->id());

        return ApiResponse::success(
            data: new TankMixRecipeResource($recipe),
            message: "Đã khôi phục công thức {$recipe->recipe_code} thành công"
        );
    }

    private function resolveCooperativeId(): ?string
    {
        return $this->tenantContext->getCooperativeId() ?: auth()->user()?->cooperative_id;
    }

    /**
     * Phương án A: Sổ tay công thức dành cho Quản trị / Ban điều hành / Kỹ sư / Ban kiểm soát / Cán bộ HTX.
     */
    private function canViewRecipes(): bool
    {
        $user = auth()->user();
        if (!$user instanceof UserModel) {
            return false;
        }

        if ($user->hasRole('SYSTEM_ADMIN') || $user->hasRole('CRITERIA_ADMIN')) {
            return true;
        }

        if (
            $user->hasRole('HTX_OWNER')
            || $user->hasRole('HTX_DIRECTOR')
            || $user->hasRole('HTX_SUPERVISOR')
            || $user->hasRole('HTX_STAFF')
            || $user->hasRole('AGRICULTURE_OFFICER')
        ) {
            return true;
        }

        return Gate::allows('AGRICULTURE.UPDATE');
    }

    /**
     * Separation of Duties: Ban kiểm soát (HTX_SUPERVISOR) chỉ xem, không tự ban hành/thu hồi bài pha.
     */
    private function canManageRecipes(): bool
    {
        $user = auth()->user();
        if (!$user instanceof UserModel) {
            return false;
        }

        if ($user->hasRole('SYSTEM_ADMIN') || $user->hasRole('CRITERIA_ADMIN')) {
            return true;
        }

        if ($user->hasRole('HTX_SUPERVISOR') && !$user->hasRole('HTX_OWNER') && !$user->hasRole('HTX_DIRECTOR') && !$user->hasRole('AGRICULTURE_OFFICER')) {
            return false;
        }

        return Gate::allows('AGRICULTURE.UPDATE')
            || $user->hasRole('HTX_OWNER')
            || $user->hasRole('HTX_DIRECTOR')
            || $user->hasRole('AGRICULTURE_OFFICER');
    }
}
