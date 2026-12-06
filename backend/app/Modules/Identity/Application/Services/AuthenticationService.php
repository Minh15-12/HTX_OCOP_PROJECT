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
    public function __construct(private readonly AuditService $auditService) {}

    public function login(LoginData $dto): array
    {
        $user = UserModel::with(['roles.permissions', 'cooperative', 'member'])
            ->where('username', $dto->username)
            ->orWhereRaw('LOWER(email) = ?', [strtolower($dto->username)])
            ->first();

        if (!$user || !Hash::check($dto->password, $user->password)) {
            $this->auditService->log(
                action: 'AUTH_LOGIN_FAILED',
                entityType: 'User',
                entityId: null,
                after: ['username' => $dto->username]
            );
            throw new DomainException('Tài khoản hoặc mật khẩu không chính xác', 'INVALID_CREDENTIALS', null, 401);
        }

        if ($user->status !== 'ACTIVE') {
            throw new DomainException('Tài khoản đã bị khóa hoặc ngưng hoạt động', 'ACCOUNT_DISABLED', null, 403);
        }

        // Issue Sanctum token
        $token = $user->createToken('auth_token')->plainTextToken;

        $user->update(['last_login_at' => now()]);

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
                'roles' => $roles,
                'permissions' => $permissions,
            ],
        ];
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
