<?php

namespace Modules\Identity\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Modules\Identity\Application\DTOs\LoginData;
use Modules\Identity\Application\Services\AuthenticationService;
use Modules\Identity\Application\Services\PasswordRecoveryService;
use Modules\Identity\Application\Services\TotpService;
use Modules\Identity\Presentation\Http\Requests\ChangePasswordRequest;
use Modules\Identity\Presentation\Http\Requests\ConfirmTwoFactorRequest;
use Modules\Identity\Presentation\Http\Requests\DisableTwoFactorRequest;
use Modules\Identity\Presentation\Http\Requests\ForgotPasswordRequest;
use Modules\Identity\Presentation\Http\Requests\LoginRequest;
use Modules\Identity\Presentation\Http\Requests\ResetPasswordRequest;
use Modules\Identity\Presentation\Http\Resources\UserResource;
use Symfony\Component\HttpFoundation\Cookie as SymfonyCookie;

class AuthController extends BaseController
{
    public function __construct(
        private readonly AuthenticationService $authService,
        private readonly PasswordRecoveryService $passwordRecoveryService,
        private readonly TotpService $totpService
    ) {}

    public function login(LoginRequest $request): JsonResponse
    {
        $dto = new LoginData(
            username: $request->input('username'),
            password: $request->input('password'),
            totpCode: $request->input('totp_code'),
            recoveryCode: $request->input('recovery_code')
        );

        $result = $this->authService->login($dto);

        if (!empty($result['requires_2fa'])) {
            return ApiResponse::success(
                data: [
                    'requires_2fa' => true,
                    'token' => null,
                    'token_type' => null,
                    'user' => null,
                ],
                message: 'Vui lòng nhập mã xác thực 2 lớp (2FA) để hoàn tất đăng nhập'
            );
        }

        $remember = $request->has('remember') ? $request->boolean('remember') : true;

        return ApiResponse::success(
            data: [
                'requires_2fa' => false,
                'token' => $result['token'],
                'token_type' => $result['token_type'],
                'user' => new UserResource($result['user']),
            ],
            message: 'Đăng nhập thành công'
        )->withCookie($this->buildAuthCookie($request, $result['token'], $remember));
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
        )->withCookie($this->buildExpiredAuthCookie($request));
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
        )->withCookie($this->buildAuthCookie($request, $result['token'], true));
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

    public function twoFactorStatus(Request $request): JsonResponse
    {
        return ApiResponse::success(
            data: $this->totpService->getStatus($request->user()),
            message: 'Lấy trạng thái bảo mật 2 lớp thành công'
        );
    }

    public function twoFactorSetup(Request $request): JsonResponse
    {
        return ApiResponse::success(
            data: $this->totpService->setupForUser($request->user()),
            message: 'Đã khởi tạo mã thiết lập 2FA. Quét mã QR và nhập mã 6 chữ số để kích hoạt.'
        );
    }

    public function twoFactorConfirm(ConfirmTwoFactorRequest $request): JsonResponse
    {
        $result = $this->totpService->confirmForUser(
            user: $request->user(),
            currentPassword: (string) $request->input('current_password'),
            code: (string) $request->input('code')
        );

        return ApiResponse::success(
            data: $result,
            message: 'Kích hoạt xác thực 2 lớp (2FA) thành công. Vui lòng lưu lại các mã khôi phục.'
        );
    }

    public function twoFactorDisable(DisableTwoFactorRequest $request): JsonResponse
    {
        $this->totpService->disableForUser(
            user: $request->user(),
            currentPassword: (string) $request->input('current_password'),
            totpCode: $request->input('totp_code'),
            recoveryCode: $request->input('recovery_code')
        );

        return ApiResponse::success(
            data: ['enabled' => false],
            message: 'Đã tắt xác thực 2 lớp (2FA) cho tài khoản.'
        );
    }

    private function buildAuthCookie(Request $request, string $plainTextToken, bool $remember): SymfonyCookie
    {
        $cookieName = (string) config('security.auth_cookie.name', 'htx_ocop_auth');
        $path = (string) config('security.auth_cookie.path', '/');
        $domain = config('security.auth_cookie.domain');
        $sameSite = (string) config('security.auth_cookie.same_site', 'lax');
        $configuredSecure = config('security.auth_cookie.secure');
        $secure = is_bool($configuredSecure)
            ? $configuredSecure
            : ($request->isSecure() || app()->environment('production'));
        $minutes = $remember ? max(1, (int) config('sanctum.expiration', 30)) : 0;

        return Cookie::make(
            name: $cookieName,
            value: $plainTextToken,
            minutes: $minutes,
            path: $path,
            domain: is_string($domain) && $domain !== '' ? $domain : null,
            secure: $secure,
            httpOnly: true,
            raw: false,
            sameSite: $sameSite
        );
    }

    private function buildExpiredAuthCookie(Request $request): SymfonyCookie
    {
        $cookieName = (string) config('security.auth_cookie.name', 'htx_ocop_auth');
        $path = (string) config('security.auth_cookie.path', '/');
        $domain = config('security.auth_cookie.domain');
        $sameSite = (string) config('security.auth_cookie.same_site', 'lax');
        $configuredSecure = config('security.auth_cookie.secure');
        $secure = is_bool($configuredSecure)
            ? $configuredSecure
            : ($request->isSecure() || app()->environment('production'));

        return Cookie::make(
            name: $cookieName,
            value: '',
            minutes: -60,
            path: $path,
            domain: is_string($domain) && $domain !== '' ? $domain : null,
            secure: $secure,
            httpOnly: true,
            raw: false,
            sameSite: $sameSite
        );
    }
}
