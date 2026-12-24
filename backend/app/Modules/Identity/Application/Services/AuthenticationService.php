<?php

namespace Modules\Identity\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Presentation\Http\Resources\CooperativeResource;
use Modules\Identity\Application\DTOs\LoginData;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class AuthenticationService
{
    public function __construct(
        private readonly AuditService $auditService,
        private readonly ?TotpService $totpService = null
    ) {}

    public function login(LoginData $dto): array
    {
        $user = UserModel::with(['roles.permissions', 'cooperative', 'member'])
            ->where('username', $dto->username)
            ->orWhereRaw('LOWER(email) = ?', [strtolower($dto->username)])
            ->first();

        if ($user && $user->locked_until && $user->locked_until->isFuture()) {
            $retryMinutes = max(1, (int) ceil(now()->diffInSeconds($user->locked_until, false) / 60));
            $this->auditService->log(
                action: 'AUTH_LOGIN_LOCKED',
                entityType: 'User',
                entityId: $user->id,
                after: [
                    'username' => $user->username,
                    'locked_until' => $user->locked_until->toIso8601String(),
                ],
                actorId: $user->id,
                cooperativeId: $user->cooperative_id
            );

            throw new DomainException(
                "Tài khoản đang bị tạm khóa do đăng nhập sai nhiều lần. Vui lòng thử lại sau {$retryMinutes} phút.",
                'ACCOUNT_LOCKED',
                [
                    'locked_until' => $user->locked_until->toIso8601String(),
                    'retry_after_minutes' => $retryMinutes,
                ],
                423
            );
        }

        if (!$user || !Hash::check($dto->password, $user->password)) {
            if ($user) {
                $this->recordFailedAttemptAndMaybeLock($user);
            }

            $this->auditService->log(
                action: 'AUTH_LOGIN_FAILED',
                entityType: 'User',
                entityId: $user?->id,
                after: ['username' => $dto->username],
                cooperativeId: $user?->cooperative_id
            );
            throw new DomainException('Tài khoản hoặc mật khẩu không chính xác', 'INVALID_CREDENTIALS', null, 401);
        }

        if ($user->status !== 'ACTIVE') {
            throw new DomainException('Tài khoản đã bị khóa hoặc ngưng hoạt động', 'ACCOUNT_DISABLED', null, 403);
        }

        // Enforce RFC 6238 TOTP 2FA if enabled on this account
        if ($user->totp_enabled_at !== null && !empty($user->totp_secret)) {
            $hasChallengeInput = (is_string($dto->totpCode) && trim($dto->totpCode) !== '')
                || (is_string($dto->recoveryCode) && trim($dto->recoveryCode) !== '');

            if (!$hasChallengeInput) {
                return [
                    'requires_2fa' => true,
                    'token' => null,
                    'token_type' => null,
                    'user' => null,
                ];
            }

            $totp = $this->totpService ?? app(TotpService::class);
            if (!$totp->verifyUserChallenge($user, $dto->totpCode, $dto->recoveryCode)) {
                $this->recordFailedAttemptAndMaybeLock($user);

                $this->auditService->log(
                    action: 'AUTH_2FA_FAILED',
                    entityType: 'User',
                    entityId: $user->id,
                    after: ['username' => $user->username],
                    actorId: $user->id,
                    cooperativeId: $user->cooperative_id
                );

                throw new DomainException(
                    'Mã xác thực 2FA hoặc mã khôi phục không hợp lệ.',
                    'INVALID_2FA_CODE',
                    null,
                    401
                );
            }
        }

        // Issue Sanctum token and reset lockout counters
        $token = $user->createToken('auth_token')->plainTextToken;

        $user->update([
            'last_login_at' => now(),
            'failed_login_attempts' => 0,
            'locked_until' => null,
        ]);

        // Audit log
        $this->auditService->log(
            action: 'AUTH_LOGIN',
            entityType: 'User',
            entityId: $user->id,
            actorId: $user->id,
            cooperativeId: $user->cooperative_id
        );

        $roles = $user->roles->pluck('code')->toArray();
        $permissions = $user->roles->flatMap->permissions->pluck('code')->unique()->values()->toArray();
        $coopData = $user->cooperative
            ? (new CooperativeResource($user->cooperative))->resolve()
            : null;

        return [
            'requires_2fa' => false,
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => [
                'id' => $user->id,
                'username' => $user->username,
                'email' => $user->email,
                'full_name' => $user->full_name,
                'cooperative_id' => $user->cooperative_id,
                'cooperative_name' => $user->cooperative?->legal_name,
                'cooperative_code' => $user->cooperative?->cooperative_code,
                'cooperative' => $coopData,
                'member_id' => $user->member?->id,
                'member_code' => $user->member?->member_code,
                'status' => $user->status,
                'must_change_password' => (bool) $user->must_change_password,
                'two_factor_enabled' => $user->totp_enabled_at !== null && !empty($user->totp_secret),
                'roles' => $roles,
                'permissions' => $permissions,
            ],
        ];
    }

    private function recordFailedAttemptAndMaybeLock(UserModel $user): void
    {
        $maxAttempts = max(1, (int) config('security.lockout.max_attempts', 5));
        $lockMinutes = max(1, (int) config('security.lockout.duration_minutes', 15));

        $attempts = ((int) ($user->failed_login_attempts ?? 0)) + 1;

        if ($attempts >= $maxAttempts) {
            $lockedUntil = now()->addMinutes($lockMinutes);
            $user->update([
                'failed_login_attempts' => $attempts,
                'locked_until' => $lockedUntil,
            ]);

            $this->auditService->log(
                action: 'AUTH_ACCOUNT_LOCKED',
                entityType: 'User',
                entityId: $user->id,
                after: [
                    'username' => $user->username,
                    'failed_login_attempts' => $attempts,
                    'locked_until' => $lockedUntil->toIso8601String(),
                ],
                actorId: $user->id,
                cooperativeId: $user->cooperative_id
            );

            throw new DomainException(
                "Tài khoản đã bị tạm khóa {$lockMinutes} phút do nhập sai quá {$maxAttempts} lần liên tiếp.",
                'ACCOUNT_LOCKED',
                [
                    'locked_until' => $lockedUntil->toIso8601String(),
                    'retry_after_minutes' => $lockMinutes,
                ],
                423
            );
        }

        $user->update([
            'failed_login_attempts' => $attempts,
        ]);
    }

    public function logout(UserModel $user): void
    {
        $user->currentAccessToken()?->delete();

        $this->auditService->log(
            action: 'AUTH_LOGOUT',
            entityType: 'User',
            entityId: $user->id,
            actorId: $user->id,
            cooperativeId: $user->cooperative_id
        );
    }

    public function refresh(UserModel $user): array
    {
        if ($user->status !== 'ACTIVE') {
            throw new DomainException('Tài khoản đã bị khóa hoặc ngưng hoạt động', 'ACCOUNT_DISABLED', null, 403);
        }

        $newToken = DB::transaction(function () use ($user): string {
            $user->currentAccessToken()?->delete();

            return $user->createToken('auth_token')->plainTextToken;
        });

        return [
            'token' => $newToken,
            'token_type' => 'Bearer',
            'user' => $this->getUserInfo($user),
        ];
    }

    public function getUserInfo(UserModel $user): array
    {
        $user->loadMissing(['roles.permissions', 'cooperative', 'member']);
        $roles = $user->roles->pluck('code')->toArray();
        $permissions = $user->roles->flatMap->permissions->pluck('code')->unique()->values()->toArray();

        $coopData = $user->cooperative
            ? (new CooperativeResource($user->cooperative))->resolve()
            : null;

        return [
            'id' => $user->id,
            'username' => $user->username,
            'email' => $user->email,
            'full_name' => $user->full_name,
            'cooperative_id' => $user->cooperative_id,
            'cooperative_name' => $user->cooperative?->legal_name,
            'cooperative_code' => $user->cooperative?->cooperative_code,
            'cooperative' => $coopData,
            'member_id' => $user->member?->id,
            'member_code' => $user->member?->member_code,
            'status' => $user->status,
            'must_change_password' => (bool) $user->must_change_password,
            'two_factor_enabled' => $user->totp_enabled_at !== null && !empty($user->totp_secret),
            'roles' => $roles,
            'permissions' => $permissions,
        ];
    }

    public function changePassword(UserModel $user, string $currentPassword, string $newPassword): void
    {
        if (!Hash::check($currentPassword, $user->password)) {
            throw new DomainException('Mật khẩu hiện tại không chính xác', 'INVALID_CURRENT_PASSWORD', null, 422);
        }

        DB::transaction(function () use ($user, $newPassword): void {
            $user->update([
                'password' => Hash::make($newPassword),
                'must_change_password' => false,
            ]);

            // Revoke all other tokens except current one
            $currentToken = $user->currentAccessToken();
            if ($currentToken) {
                $user->tokens()->where('id', '!=', $currentToken->id)->delete();
            }

            $this->auditService->log(
                action: 'AUTH_PASSWORD_CHANGED',
                entityType: 'User',
                entityId: $user->id,
                actorId: $user->id,
                cooperativeId: $user->cooperative_id
            );
        });
    }
}
