<?php

namespace Modules\Notification\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Notification\Application\Services\SystemNotificationGeneratorService;
use Modules\Notification\Presentation\Http\Resources\NotificationResource;

class NotificationController extends BaseController
{
    public function __construct(private readonly TenantContext $tenantContext) {}

    /**
     * Get user's notifications with pagination and unread counter.
     */
    public function index(Request $request): JsonResponse
    {
        $user = auth()->user();
        $limit = min(max((int) $request->get('limit', 15), 1), 100);

        $paginator = $user->notifications()
            ->latest()
            ->paginate($limit);

        return ApiResponse::success(
            data: NotificationResource::collection($paginator->items()),
            message: 'Lấy danh sách thông báo thành công',
            meta: [
                'page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
                'unread_count' => $user->unreadNotifications()->count(),
            ]
        );
    }

    /**
     * Mark a notification as read.
     */
    public function markAsRead(string $id): JsonResponse
    {
        $user = auth()->user();

        $notification = $user->notifications()->find($id);

        if (!$notification) {
            return ApiResponse::error('NOTIFICATION_NOT_FOUND', 'Thông báo không tồn tại trong hệ thống', status: 404);
        }

        $notification->markAsRead();

        return ApiResponse::success(
            data: new NotificationResource($notification),
            message: 'Đã đánh dấu thông báo là đã đọc'
        );
    }

    /**
     * Mark all notifications as read for current user.
     */
    public function markAllAsRead(Request $request): JsonResponse
    {
        $user = auth()->user();
        $user->unreadNotifications()->update(['read_at' => now()]);

        return ApiResponse::success(
            data: null,
            message: 'Đã đánh dấu tất cả thông báo là đã đọc'
        );
    }

    /**
     * Kích hoạt quét và đồng bộ thông báo hệ thống tức thì
     */
    public function syncSystemNotifications(
        Request $request,
        SystemNotificationGeneratorService $generatorService
    ): JsonResponse {
        $user = auth()->user();
        if (!$this->canSyncSystemNotifications($user)) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Bạn không có quyền đồng bộ thông báo vận hành hệ thống',
                status: 403
            );
        }

        $cooperativeId = $this->tenantContext->getCooperativeId() ?: $user?->cooperative_id;
        if (!$cooperativeId && !$user?->hasRole('SYSTEM_ADMIN')) {
            return ApiResponse::error(
                'TENANT_REQUIRED',
                'Cần xác định Hợp tác xã trước khi đồng bộ thông báo',
                status: 400
            );
        }

        $result = $generatorService->generateNotifications($cooperativeId);

        return ApiResponse::success(
            data: $result,
            message: $result['message']
        );
    }

    private function canSyncSystemNotifications($user): bool
    {
        if (!$user) {
            return false;
        }

        if ($user->hasRole('SYSTEM_ADMIN')) {
            return true;
        }

        foreach (SystemNotificationGeneratorService::MANAGEMENT_ROLE_CODES as $roleCode) {
            if ($user->hasRole($roleCode)) {
                return true;
            }
        }

        return false;
    }
}
