<?php

namespace Modules\Identity\Presentation\Http\Middleware;

use App\Shared\Application\Responses\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Symfony\Component\HttpFoundation\Response;

class EnsurePasswordChanged
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user instanceof UserModel && $user->must_change_password) {
            return ApiResponse::error(
                code: 'PASSWORD_CHANGE_REQUIRED',
                message: 'Tài khoản của bạn đang sử dụng mật khẩu tạm hoặc được yêu cầu đổi mật khẩu trước khi tiếp tục thao tác.',
                status: 403
            );
        }

        return $next($request);
    }
}
