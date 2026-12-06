<?php

namespace Modules\Identity\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Modules\Identity\Application\DTOs\LoginData;
use Modules\Identity\Application\Services\AuthenticationService;
use Modules\Identity\Application\Services\PasswordRecoveryService;
use Modules\Identity\Presentation\Http\Requests\ChangePasswordRequest;
use Modules\Identity\Presentation\Http\Requests\ForgotPasswordRequest;
use Modules\Identity\Presentation\Http\Requests\LoginRequest;
use Modules\Identity\Presentation\Http\Requests\ResetPasswordRequest;
use Modules\Identity\Presentation\Http\Resources\UserResource;

class AuthController extends BaseController
{
    public function __construct(
        private readonly AuthenticationService $authService,
        private readonly PasswordRecoveryService $passwordRecoveryService
    ) {}

    public function login(LoginRequest $request): JsonResponse
    {
        $dto = new LoginData(
            username: $request->input('username'),
            password: $request->input('password')
        );

        $result = $this->authService->login($dto);

        return ApiResponse::success(
            data: [
                'token' => $result['token'],
                'token_type' => $result['token_type'],
                'user' => new UserResource($result['user']),
            ],
            message: 'Đăng nhập thành công'
        );
    }

    public function me(Request $request): JsonResponse
    {
        $userData = $this->authService->getUserInfo($request->user());

        return ApiResponse::success(
            data: new UserResource($userData),
            message: 'Lấy thông tin người dùng thành công'
        );
    }

    public function logout(Request $request): JsonResponse
    {
        $this->authService->logout($request->user());

        return ApiResponse::success(
            data: null,
            message: 'Đăng xuất thành công'
        );
    }

    public function refresh(Request $request): JsonResponse
    {
        $result = $this->authService->refresh($request->user());

        return ApiResponse::success(
            data: [
                'token' => $result['token'],
                'token_type' => $result['token_type'],
                'user' => new UserResource($result['user']),
            ],
            message: 'Gia hạn phiên đăng nhập thành công'
        );
    }

    public function changePassword(ChangePasswordRequest $request): JsonResponse
    {
        $this->authService->changePassword(
            user: $request->user(),
            currentPassword: $request->input('current_password'),
            newPassword: $request->input('new_password')
        );

        return ApiResponse::success(
            data: null,
            message: 'Đổi mật khẩu thành công'
        );
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $result = $this->passwordRecoveryService->requestRecovery(
            identifier: $request->input('identifier'),
            ipAddress: $request->ip()
        );

        return ApiResponse::success(
            data: ['delivery_mode' => $result['delivery_mode']],
            message: $result['message']
        );
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $this->passwordRecoveryService->resetWithToken(
            email: $request->input('email'),
            token: $request->input('token'),
            newPassword: $request->input('password')
        );

        return ApiResponse::success(
            data: null,
            message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.'
        );
    }
}
