<?php

namespace Modules\Ocop\Dossier\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Dossier\Application\DTOs\CreateOcopApplicationDTO;
use Modules\Ocop\Dossier\Application\DTOs\UpdateOcopApplicationDTO;
use Modules\Ocop\Dossier\Application\Services\OcopApplicationService;
use Modules\Ocop\Dossier\Presentation\Http\Requests\CreateOcopApplicationRequest;
use Modules\Ocop\Dossier\Presentation\Http\Requests\UpdateOcopApplicationRequest;
use Modules\Ocop\Dossier\Presentation\Http\Resources\ApplicationDetailResource;
use Modules\Ocop\Dossier\Presentation\Http\Resources\OcopApplicationResource;
use Modules\Ocop\Services\OcopScoreSuggestionService;

class OcopApplicationController extends BaseController
{
    public function __construct(
        private readonly OcopApplicationService $applicationService,
        private readonly OcopScoreSuggestionService $scoreSuggestionService
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.READ') && !Gate::allows('OCOP.APPLICATION.VIEW') && !Gate::allows('OCOP.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem danh sách hồ sơ OCOP', status: 403);
        }

        $filters = $request->only(['status', 'product_id', 'criteria_version_id', 'search']);
        $perPage = (int) $request->get('per_page', 15);
        $sort = (string) $request->get('sort', '-created_at');

        $paginator = $this->applicationService->listApplications($filters, $perPage, $sort);

        return $this->success(
            data: OcopApplicationResource::collection($paginator->items()),
            message: 'Tải danh sách hồ sơ OCOP thành công',
            meta: [
                'pagination' => [
                    'current_page' => $paginator->currentPage(),
                    'per_page' => $paginator->perPage(),
                    'total' => $paginator->total(),
                    'last_page' => $paginator->lastPage(),
                ],
            ]
        );
    }

    public function store(CreateOcopApplicationRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.CREATE') && !Gate::allows('OCOP.CREATE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền khởi tạo hồ sơ OCOP', status: 403);
        }

        $dto = CreateOcopApplicationDTO::fromArray($request->validated());
        $app = $this->applicationService->createApplication($dto);

        return $this->success(
            data: new OcopApplicationResource($app),
            message: 'Khởi tạo hồ sơ OCOP thành công',
            status: 201
        );
    }

    public function show(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.READ') && !Gate::allows('OCOP.APPLICATION.VIEW') && !Gate::allows('OCOP.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem chi tiết hồ sơ OCOP', status: 403);
        }

        $app = $this->applicationService->getApplicationById($id);

        return $this->success(
            data: new ApplicationDetailResource($app),
            message: 'Tải thông tin chi tiết hồ sơ OCOP thành công'
        );
    }

    public function update(string $id, UpdateOcopApplicationRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.UPDATE') && !Gate::allows('OCOP.UPDATE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật hồ sơ OCOP', status: 403);
        }

        $dto = UpdateOcopApplicationDTO::fromArray($request->validated());
        $app = $this->applicationService->updateApplication($id, $dto);

        return $this->success(
            data: new OcopApplicationResource($app),
            message: 'Cập nhật thông tin hồ sơ OCOP thành công'
        );
    }

    public function readyForSubmission(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->error('UNAUTHENTICATED', 'Chưa đăng nhập', 401);
        }

        $forbiddenRoles = ['STOREKEEPER', 'ACCOUNTANT', 'EVALUATOR', 'COUNCIL_MEMBER', 'AUDITOR', 'MEMBER', 'HTX_MEMBER'];
        foreach ($forbiddenRoles as $forbiddenRole) {
            if ($user->hasRole($forbiddenRole) && !$user->hasRole('HTX_OWNER') && !$user->hasRole('SYSTEM_ADMIN')) {
                return $this->error(
                    code: 'FORBIDDEN_ROLE',
                    message: 'Vai trò của bạn không có thẩm quyền chuẩn bị nộp hồ sơ OCOP',
                    status: 403
                );
            }
        }

        $authorized = $user->hasPermission('OCOP_APPLICATION.UPDATE')
            || $user->hasPermission('OCOP_APPLICATION.SUBMIT')
            || $user->hasRole('HTX_OWNER')
            || $user->hasRole('HTX_DIRECTOR')
            || $user->hasRole('COOP_ADMIN')
            || $user->hasRole('HTX_STAFF')
            || $user->hasRole('OCOP_PREPARER')
            || $user->hasRole('SYSTEM_ADMIN');

        if (!$authorized) {
            return $this->error(
                code: 'FORBIDDEN',
                message: 'Bạn không có quyền chuyển trạng thái sẵn sàng nộp hồ sơ OCOP',
                status: 403
            );
        }

        $app = $this->applicationService->markReadyForSubmission($id);

        return $this->success(
            data: new ApplicationDetailResource($app),
            message: 'Xác nhận hồ sơ sẵn sàng nộp thành công'
        );
    }

    public function submit(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->error('UNAUTHENTICATED', 'Chưa đăng nhập', 401);
        }

        // SoD Defense: legal dossier submission strictly belongs to HTX legal representatives / SYSTEM_ADMIN
        $forbiddenRoles = ['STOREKEEPER', 'ACCOUNTANT', 'EVALUATOR', 'COUNCIL_MEMBER', 'COUNCIL_SECRETARY', 'AUDITOR', 'MEMBER', 'HTX_MEMBER', 'OCOP_PREPARER', 'HTX_STAFF'];
        foreach ($forbiddenRoles as $forbiddenRole) {
            if ($user->hasRole($forbiddenRole) && !$user->hasRole('HTX_OWNER') && !$user->hasRole('HTX_DIRECTOR') && !$user->hasRole('SYSTEM_ADMIN')) {
                return $this->error(
                    code: 'FORBIDDEN_ROLE',
                    message: 'Vai trò của bạn không có thẩm quyền pháp lý nộp hồ sơ OCOP (chỉ Chủ tịch/Giám đốc HTX)',
                    status: 403
                );
            }
        }

        // Permitted cooperative legal roles & explicit OCOP_APPLICATION.SUBMIT permission
        $authorized = $user->hasPermission('OCOP_APPLICATION.SUBMIT')
            || $user->hasRole('HTX_OWNER')
            || $user->hasRole('HTX_DIRECTOR')
            || $user->hasRole('COOP_ADMIN')
            || $user->hasRole('SYSTEM_ADMIN');

        if (!$authorized) {
            return $this->error(
                code: 'FORBIDDEN',
                message: 'Chỉ Chủ tịch/Đại diện HTX hoặc tài khoản có quyền nộp hồ sơ OCOP mới có thể thực hiện thao tác này',
                status: 403
            );
        }

        $app = $this->applicationService->submitApplication($id, $user->id);

        return $this->success(
            data: new ApplicationDetailResource($app),
            message: 'Nộp hồ sơ OCOP thành công. Hồ sơ đã chuyển sang trạng thái khóa (Read-Only)'
        );
    }

    public function scoreSuggestions(string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.READ') && !Gate::allows('OCOP.APPLICATION.VIEW') && !Gate::allows('OCOP.READ')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xem gợi ý điểm tự chấm OCOP', status: 403);
        }

        $suggestions = $this->scoreSuggestionService->getScoreSuggestions($id);

        return $this->success(
            data: $suggestions,
            message: 'Tải danh sách gợi ý điểm tự chấm OCOP thông minh thành công'
        );
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        if (!$user) {
            return $this->error('UNAUTHENTICATED', 'Chưa đăng nhập', 401);
        }

        if (!Gate::allows('OCOP_APPLICATION.UPDATE') && !Gate::allows('OCOP_APPLICATION.CREATE') && !Gate::allows('OCOP.DELETE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền xóa hồ sơ OCOP', status: 403);
        }

        $forbiddenRoles = ['STOREKEEPER', 'ACCOUNTANT', 'EVALUATOR', 'COUNCIL_MEMBER', 'AUDITOR', 'MEMBER', 'HTX_MEMBER'];
        foreach ($forbiddenRoles as $forbiddenRole) {
            if ($user->hasRole($forbiddenRole) && !$user->hasRole('HTX_OWNER') && !$user->hasRole('SYSTEM_ADMIN')) {
                return $this->error(
                    code: 'FORBIDDEN_ROLE',
                    message: 'Vai trò của bạn không có thẩm quyền xóa hồ sơ OCOP',
                    status: 403
                );
            }
        }

        $this->applicationService->deleteApplication($id, $user->id);

        return $this->success(
            data: null,
            message: 'Đã xóa hồ sơ OCOP thành công'
        );
    }

    public function syncSnapshots(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.UPDATE') && !Gate::allows('OCOP.UPDATE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền đồng bộ dữ liệu hồ sơ OCOP', status: 403);
        }

        $user = $request->user();
        $app = $this->applicationService->syncSnapshots($id, $user?->id);

        return $this->success(
            data: new ApplicationDetailResource($app),
            message: 'Đã đồng bộ thông tin Chủ thể & Sản phẩm mới nhất vào hồ sơ OCOP'
        );
    }

    public function updateChecklist(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('OCOP_APPLICATION.UPDATE') && !Gate::allows('OCOP.UPDATE')) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền cập nhật danh mục thành phần hồ sơ OCOP', status: 403);
        }

        $validated = $request->validate([
            'items' => ['required', 'array'],
            'items.*.status' => ['required', 'string', 'in:PENDING,COMPLETED,NOT_APPLICABLE'],
            'items.*.linked_evidence_id' => ['nullable', 'uuid'],
        ]);

        $user = $request->user();
        $app = $this->applicationService->updateChecklist($id, $validated['items'], $user?->id);

        return $this->success(
            data: new ApplicationDetailResource($app),
            message: 'Cập nhật danh mục thành phần hồ sơ (Biểu 02) thành công'
        );
    }
}
