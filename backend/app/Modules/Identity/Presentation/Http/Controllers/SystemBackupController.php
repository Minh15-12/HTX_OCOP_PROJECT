<?php

namespace Modules\Identity\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Identity\Application\Services\SystemBackupService;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class SystemBackupController extends BaseController
{
    public function __construct(private readonly SystemBackupService $backupService) {}

    public function index(Request $request): JsonResponse
    {
        if (!$this->isSystemAdmin($request)) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị viên hệ thống (SYSTEM_ADMIN) mới có quyền quản lý sao lưu', status: 403);
        }

        return ApiResponse::success(
            data: $this->backupService->listBackups(),
            message: 'Lấy danh sách bản sao lưu hệ thống thành công'
        );
    }

    public function store(Request $request): JsonResponse
    {
        if (!$this->isSystemAdmin($request)) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị viên hệ thống (SYSTEM_ADMIN) mới được phép tạo bản sao lưu', status: 403);
        }

        $backup = $this->backupService->createBackup($request->user());

        return ApiResponse::success(
            data: $backup,
            message: 'Tạo bản sao lưu dữ liệu hệ thống kèm chữ ký SHA-256 thành công',
            status: 201
        );
    }

    public function download(Request $request, string $filename): BinaryFileResponse|JsonResponse
    {
        if (!$this->isSystemAdmin($request)) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị viên hệ thống (SYSTEM_ADMIN) mới được tải bản sao lưu', status: 403);
        }

        $path = $this->backupService->resolveSafePath($filename);

        return response()->download($path, $filename, [
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function restore(Request $request, string $filename): JsonResponse
    {
        if (!$this->isSystemAdmin($request)) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Quản trị viên hệ thống (SYSTEM_ADMIN) mới được phép phục hồi dữ liệu', status: 403);
        }

        $result = $this->backupService->restoreBackup($filename, $request->user());

        return ApiResponse::success(
            data: $result,
            message: 'Kiểm tra toàn vẹn SHA-256 và phục hồi dữ liệu thành công'
        );
    }

    private function isSystemAdmin(Request $request): bool
    {
        $user = $request->user();

        return $user !== null && $user->roles()->where('code', 'SYSTEM_ADMIN')->exists();
    }
}
