<?php

namespace Modules\Identity\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Identity\Application\Services\PasswordRecoveryService;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Identity\Presentation\Http\Resources\UserResource;

class UserController extends BaseController
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly PasswordRecoveryService $passwordRecoveryService
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('USER.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem danh sách người dùng', status: 403);
        }

        $query = UserModel::with(['roles', 'cooperative']);

        // Multi-tenant scope filtering
        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $users = $query->paginate(15);

        return ApiResponse::success(
            data: UserResource::collection($users),
            message: 'Lấy danh sách người dùng thành công'
        );
    }

    public function store(Request $request): JsonResponse
    {
        if (!Gate::allows('USER.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền tạo mới người dùng', status: 403);
        }

        $actor = auth()->user();
        $isSystemAdmin = $actor instanceof UserModel && $actor->hasRole('SYSTEM_ADMIN');

        $validated = $request->validate([
            'username' => 'required|string|max:100|unique:users,username',
            'email' => 'required|email|max:255|unique:users,email',
            'password' => 'required|string|min:8',
            'full_name' => 'required|string|max:255',
            'phone_number' => 'nullable|string|max:30',
            'role_code' => 'required|string|exists:roles,code',
            'cooperative_id' => 'nullable|uuid|exists:cooperatives,id',
        ]);

        if (!$isSystemAdmin && in_array(strtoupper($validated['role_code']), RoleModel::PRIVILEGED_GLOBAL_OR_COUNCIL_ROLES, true)) {
            return ApiResponse::error('FORBIDDEN_PRIVILEGE_ESCALATION', 'Bạn không có quyền cấp vai trò quản trị toàn hệ thống hoặc Hội đồng OCOP độc lập', status: 403);
        }

        $scopedCoopId = $this->tenantContext->getCooperativeId() ?: $actor?->cooperative_id;
        if (!$isSystemAdmin && !empty($validated['cooperative_id']) && $scopedCoopId && $validated['cooperative_id'] !== $scopedCoopId) {
            return ApiResponse::error('UNAUTHORIZED_TENANT_ACCESS', 'Bạn không có quyền tạo tài khoản cho Hợp tác xã khác', status: 403);
        }

        $cooperativeId = $isSystemAdmin
            ? ($validated['cooperative_id'] ?? $this->tenantContext->getCooperativeId())
            : $scopedCoopId;

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => $validated['username'],
            'email' => strtolower($validated['email']),
            'password' => Hash::make($validated['password']),
            'full_name' => $validated['full_name'],
            'phone_number' => $validated['phone_number'] ?? null,
            'cooperative_id' => $cooperativeId,
            'status' => 'ACTIVE',
            'must_change_password' => true,
        ]);

        $role = RoleModel::where('code', $validated['role_code'])->first();
        if ($role) {
            $user->roles()->attach($role->id);
        }

        $this->auditService->log(
            action: 'USER_CREATED',
            entityType: 'User',
            entityId: $user->id,
            after: ['username' => $user->username, 'role' => $validated['role_code']],
            cooperativeId: $cooperativeId
        );

        return ApiResponse::success(
            data: new UserResource($user->load(['roles', 'cooperative'])),
            message: 'Tạo mới người dùng thành công',
            status: 201
        );
    }

    public function update(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('USER.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền cập nhật người dùng', status: 403);
        }

        $user = UserModel::with('roles')->find($id);
        if (!$user) {
            return ApiResponse::error('NOT_FOUND', 'Không tìm thấy người dùng', status: 404);
        }

        $actor = auth()->user();
        $isSystemAdmin = $actor instanceof UserModel && $actor->hasRole('SYSTEM_ADMIN');
        if ($this->tenantContext->hasTenant() && $user->cooperative_id !== $this->tenantContext->getCooperativeId()) {
            return ApiResponse::error('UNAUTHORIZED_TENANT_ACCESS', 'Bạn không có quyền cập nhật người dùng của Hợp tác xã khác', status: 403);
        }

        $validated = $request->validate([
            'full_name' => 'nullable|string|max:255',
            'phone_number' => 'nullable|string|max:30',
            'email' => 'nullable|email|max:255|unique:users,email,'.$id,
            'role_code' => 'nullable|string|exists:roles,code',
            'status' => 'nullable|string|in:ACTIVE,LOCKED,DISABLED',
        ]);

        $targetHasPrivilegedRole = $user->roles->contains(
            fn ($r) => in_array(strtoupper((string) $r->code), RoleModel::PRIVILEGED_GLOBAL_OR_COUNCIL_ROLES, true)
        );
        $requestedPrivilegedRole = !empty($validated['role_code'])
            && in_array(strtoupper($validated['role_code']), RoleModel::PRIVILEGED_GLOBAL_OR_COUNCIL_ROLES, true);

        if (!$isSystemAdmin && ($targetHasPrivilegedRole || $requestedPrivilegedRole)) {
            return ApiResponse::error('FORBIDDEN_PRIVILEGE_ESCALATION', 'Bạn không có quyền gán hoặc chỉnh sửa tài khoản quản trị toàn hệ thống / Hội đồng OCOP độc lập', status: 403);
        }

        $user->update(array_filter([
            'full_name' => $validated['full_name'] ?? null,
            'phone_number' => $validated['phone_number'] ?? null,
            'email' => isset($validated['email']) ? strtolower($validated['email']) : null,
            'status' => $validated['status'] ?? null,
        ]));

        if (!empty($validated['role_code'])) {
            $role = RoleModel::where('code', $validated['role_code'])->first();
            if ($role) {
                $user->roles()->sync([$role->id]);
            }
        }

        if (isset($validated['status']) && $validated['status'] !== 'ACTIVE') {
            $user->tokens()->delete();
        }

        $this->auditService->log(
            action: 'USER_UPDATED',
            entityType: 'User',
            entityId: $user->id,
            after: $validated,
            cooperativeId: $user->cooperative_id
        );

        return ApiResponse::success(
            data: new UserResource($user->load(['roles', 'cooperative'])),
            message: 'Cập nhật người dùng thành công'
        );
    }

    public function toggleStatus(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('USER.LOCK') && !Gate::allows('USER.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền khóa/mở khóa tài khoản người dùng', status: 403);
        }

        $user = UserModel::with('roles')->find($id);
        if (!$user) {
            return ApiResponse::error('NOT_FOUND', 'Không tìm thấy người dùng', status: 404);
        }

        $actor = auth()->user();
        $isSystemAdmin = $actor instanceof UserModel && $actor->hasRole('SYSTEM_ADMIN');
        if ($this->tenantContext->hasTenant() && $user->cooperative_id !== $this->tenantContext->getCooperativeId()) {
            return ApiResponse::error('UNAUTHORIZED_TENANT_ACCESS', 'Bạn không có quyền thay đổi trạng thái người dùng của Hợp tác xã khác', status: 403);
        }

        $targetHasPrivilegedRole = $user->roles->contains(
            fn ($r) => in_array(strtoupper((string) $r->code), RoleModel::PRIVILEGED_GLOBAL_OR_COUNCIL_ROLES, true)
        );
        if (!$isSystemAdmin && $targetHasPrivilegedRole) {
            return ApiResponse::error('FORBIDDEN_PRIVILEGE_ESCALATION', 'Bạn không có quyền khóa tài khoản quản trị toàn hệ thống hoặc Hội đồng OCOP độc lập', status: 403);
        }

        if ($actor && $user->id === $actor->id) {
            return ApiResponse::error('CANNOT_LOCK_SELF', 'Bạn không thể tự khóa tài khoản đang đăng nhập', status: 422);
        }

        $newStatus = $user->status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE';
        $user->update(['status' => $newStatus]);

        if ($newStatus !== 'ACTIVE') {
            $user->tokens()->delete();
        }

        $this->auditService->log(
            action: 'USER_STATUS_TOGGLED',
            entityType: 'User',
            entityId: $user->id,
            after: ['status' => $newStatus],
            cooperativeId: $user->cooperative_id
        );

        return ApiResponse::success(
            data: new UserResource($user->load(['roles', 'cooperative'])),
            message: $newStatus === 'ACTIVE' ? 'Đã kích hoạt tài khoản' : 'Đã khóa tài khoản'
        );
    }

    public function resetPassword(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('USER.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền đặt lại mật khẩu người dùng', status: 403);
        }

        $result = $this->passwordRecoveryService->adminResetPassword(
            actor: $request->user(),
            targetUserId: $id
        );

        return ApiResponse::success(
            data: [
                'user' => new UserResource($result['user']),
                'temporary_password' => $result['temporary_password'],
                'must_change_password' => true,
            ],
            message: 'Đặt lại mật khẩu thành công. Vui lòng bàn giao mật khẩu tạm cho người dùng.'
        )
            ->header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
            ->header('Pragma', 'no-cache');
    }

    public function passwordResetRequests(Request $request): JsonResponse
    {
        if (!Gate::allows('USER.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem yêu cầu đặt lại mật khẩu', status: 403);
        }

        $requests = $this->passwordRecoveryService->listPendingResetRequests($request->user());

        $data = $requests->map(fn ($item) => [
            'id' => $item->id,
            'user_id' => $item->user_id,
            'username' => $item->user?->username,
            'full_name' => $item->user?->full_name,
            'email' => $item->user?->email,
            'cooperative_id' => $item->cooperative_id,
            'identifier_input' => $item->identifier_input,
            'status' => $item->status,
            'requested_ip' => $item->requested_ip,
            'created_at' => $item->created_at?->toIso8601String(),
        ])->values();

        return ApiResponse::success(
            data: $data,
            message: 'Lấy danh sách yêu cầu đặt lại mật khẩu thành công'
        );
    }

    public function dismissPasswordResetRequest(Request $request, string $requestId): JsonResponse
    {
        if (!Gate::allows('USER.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xử lý yêu cầu đặt lại mật khẩu', status: 403);
        }

        $this->passwordRecoveryService->dismissResetRequest($request->user(), $requestId);

        return ApiResponse::success(
            data: null,
            message: 'Đã đóng yêu cầu đặt lại mật khẩu'
        );
    }
}
