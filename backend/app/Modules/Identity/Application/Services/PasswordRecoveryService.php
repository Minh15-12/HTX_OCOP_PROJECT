<?php

namespace Modules\Identity\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Identity\Infrastructure\Persistence\Models\PasswordResetRequestModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Notification\Domain\Notifications\PasswordResetRequestNotification;
use Modules\Notification\Domain\Notifications\ResetPasswordMailNotification;

class PasswordRecoveryService
{
    public const TOKEN_TTL_MINUTES = 15;

    public const GENERIC_RECOVERY_MESSAGE = 'Nếu thông tin tài khoản hợp lệ tồn tại trong hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi hoặc yêu cầu đã được chuyển tới Quản trị viên HTX.';

    public function __construct(
        private readonly AuditService $auditService,
        private readonly TenantContext $tenantContext
    ) {}

    /**
     * Tier 1 + Tier 2 hybrid recovery entry point with anti-enumeration behavior.
     */
    public function requestRecovery(string $identifier, ?string $ipAddress = null): array
    {
        $normalized = trim($identifier);

        $user = UserModel::with('roles')
            ->where('username', $normalized)
            ->orWhereRaw('LOWER(email) = ?', [Str::lower($normalized)])
            ->first();

        if (!$user || $user->status !== 'ACTIVE') {
            return [
                'message' => self::GENERIC_RECOVERY_MESSAGE,
                'delivery_mode' => 'AUTO',
            ];
        }

        if ($this->isEmailDeliveryConfigured() && !empty($user->email)) {
            $rawToken = $this->issueEmailResetToken($user);
            $user->notify(new ResetPasswordMailNotification(
                token: $rawToken,
                email: $user->email,
                fullName: $user->full_name
            ));

            return [
                'message' => self::GENERIC_RECOVERY_MESSAGE,
                'delivery_mode' => 'AUTO',
            ];
        }

        $this->createInternalResetRequest($user, $normalized, $ipAddress);

        return [
            'message' => self::GENERIC_RECOVERY_MESSAGE,
            'delivery_mode' => 'AUTO',
        ];
    }

    /**
     * Tier 2: Reset password using one-time email token.
     */
    public function resetWithToken(string $email, string $token, string $newPassword): void
    {
        $normalizedEmail = Str::lower(trim($email));

        $record = DB::table('password_reset_tokens')
            ->where('email', $normalizedEmail)
            ->first();

        if (!$record || !$record->created_at) {
            throw new DomainException('Liên kết hoặc mã khôi phục mật khẩu không hợp lệ.', 'INVALID_RESET_TOKEN', null, 422);
        }

        if (Carbon::parse($record->created_at)->lt(now()->subMinutes(self::TOKEN_TTL_MINUTES))) {
            DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();
            throw new DomainException('Mã khôi phục mật khẩu đã hết hạn (quá 15 phút). Vui lòng gửi yêu cầu mới.', 'RESET_TOKEN_EXPIRED', null, 422);
        }

        if (!Hash::check($token, $record->token)) {
            throw new DomainException('Liên kết hoặc mã khôi phục mật khẩu không hợp lệ.', 'INVALID_RESET_TOKEN', null, 422);
        }

        DB::transaction(function () use ($normalizedEmail, $newPassword): void {
            $user = UserModel::whereRaw('LOWER(email) = ?', [$normalizedEmail])
                ->lockForUpdate()
                ->first();

            if (!$user || $user->status !== 'ACTIVE') {
                throw new DomainException('Tài khoản không tồn tại hoặc đang bị khóa.', 'ACCOUNT_DISABLED', null, 422);
            }

            $user->update([
                'password' => Hash::make($newPassword),
                'must_change_password' => false,
            ]);

            $user->tokens()->delete();

            DB::table('password_reset_tokens')->where('email', $normalizedEmail)->delete();

            PasswordResetRequestModel::where('user_id', $user->id)
                ->where('status', 'PENDING')
                ->update([
                    'status' => 'RESOLVED',
                    'resolved_by' => $user->id,
                    'resolved_at' => now(),
                ]);

            $this->auditService->log(
                action: 'AUTH_PASSWORD_RESET_COMPLETED',
                entityType: 'User',
                entityId: $user->id,
                after: ['method' => 'EMAIL_TOKEN'],
                actorId: $user->id,
                cooperativeId: $user->cooperative_id
            );
        });
    }

    /**
     * Tier 1: Admin-assisted temporary password reset with strict tenant & privilege checks.
     */
    public function adminResetPassword(UserModel $actor, string $targetUserId): array
    {
        $actor->loadMissing('roles');
        $targetUser = UserModel::with(['roles', 'cooperative'])->find($targetUserId);

        if (!$targetUser) {
            throw new DomainException('Không tìm thấy người dùng', 'NOT_FOUND', null, 404);
        }

        $this->assertCanManageTargetUser($actor, $targetUser);

        if ($targetUser->id === $actor->id) {
            throw new DomainException(
                'Vui lòng sử dụng chức năng Đổi mật khẩu cá nhân cho tài khoản của chính bạn.',
                'SELF_RESET_NOT_ALLOWED',
                null,
                422
            );
        }

        $temporaryPassword = $this->generateTemporaryPassword();

        DB::transaction(function () use ($actor, $targetUser, $temporaryPassword): void {
            $targetUser->update([
                'password' => Hash::make($temporaryPassword),
                'must_change_password' => true,
            ]);

            // Immediately revoke all existing API sessions
            $targetUser->tokens()->delete();

            PasswordResetRequestModel::where('user_id', $targetUser->id)
                ->where('status', 'PENDING')
                ->update([
                    'status' => 'RESOLVED',
                    'resolved_by' => $actor->id,
                    'resolved_at' => now(),
                ]);

            $this->auditService->log(
                action: 'USER_PASSWORD_RESET_BY_ADMIN',
                entityType: 'User',
                entityId: $targetUser->id,
                after: [
                    'target_username' => $targetUser->username,
                    'must_change_password' => true,
                ],
                actorId: $actor->id,
                cooperativeId: $targetUser->cooperative_id
            );
        });

        return [
            'user' => $targetUser->fresh(['roles', 'cooperative']),
            'temporary_password' => $temporaryPassword,
        ];
    }

    public function listPendingResetRequests(UserModel $actor): Collection
    {
        $actor->loadMissing('roles');
        $isSystemAdmin = $actor->hasRole('SYSTEM_ADMIN');

        $query = PasswordResetRequestModel::with(['user.roles'])
            ->where('status', 'PENDING')
            ->orderBy('created_at', 'desc');

        $scopedCoopId = $this->tenantContext->getCooperativeId() ?: $actor->cooperative_id;
        if (!$isSystemAdmin || $this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $scopedCoopId);
        }

        return $query->get();
    }

    public function dismissResetRequest(UserModel $actor, string $requestId): void
    {
        $actor->loadMissing('roles');
        $resetRequest = PasswordResetRequestModel::withoutTenantScope()
            ->with('user.roles')
            ->find($requestId);

        if (!$resetRequest) {
            throw new DomainException('Không tìm thấy yêu cầu khôi phục mật khẩu', 'NOT_FOUND', null, 404);
        }

        $isSystemAdmin = $actor->hasRole('SYSTEM_ADMIN');
        $scopedCoopId = $this->tenantContext->getCooperativeId() ?: $actor->cooperative_id;

        if (!$isSystemAdmin && $resetRequest->cooperative_id !== $scopedCoopId) {
            throw new DomainException(
                'Bạn không có quyền xử lý yêu cầu thuộc Hợp tác xã khác.',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        if ($resetRequest->status !== 'PENDING') {
            return;
        }

        DB::transaction(function () use ($actor, $resetRequest): void {
            $resetRequest->update([
                'status' => 'DISMISSED',
                'resolved_by' => $actor->id,
                'resolved_at' => now(),
            ]);

            $this->auditService->log(
                action: 'USER_PASSWORD_RESET_REQUEST_DISMISSED',
                entityType: 'PasswordResetRequest',
                entityId: $resetRequest->id,
                after: ['user_id' => $resetRequest->user_id],
                actorId: $actor->id,
                cooperativeId: $resetRequest->cooperative_id
            );
        });
    }

    private function issueEmailResetToken(UserModel $user): string
    {
        $rawToken = Str::random(64);
        $normalizedEmail = Str::lower($user->email);

        DB::transaction(function () use ($user, $normalizedEmail, $rawToken): void {
            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $normalizedEmail],
                [
                    'token' => Hash::make($rawToken),
                    'created_at' => now(),
                ]
            );

            $this->auditService->log(
                action: 'AUTH_PASSWORD_RESET_EMAIL_SENT',
                entityType: 'User',
                entityId: $user->id,
                after: ['method' => 'EMAIL_TOKEN'],
                actorId: $user->id,
                cooperativeId: $user->cooperative_id
            );
        });

        return $rawToken;
    }

    private function createInternalResetRequest(UserModel $user, string $identifierInput, ?string $ipAddress): void
    {
        $existingPending = PasswordResetRequestModel::where('user_id', $user->id)
            ->where('status', 'PENDING')
            ->where('created_at', '>=', now()->subMinutes(10))
            ->first();

        if ($existingPending) {
            return;
        }

        $resetRequest = DB::transaction(function () use ($user, $identifierInput, $ipAddress): PasswordResetRequestModel {
            $created = PasswordResetRequestModel::create([
                'user_id' => $user->id,
                'cooperative_id' => $user->cooperative_id,
                'identifier_input' => $identifierInput,
                'status' => 'PENDING',
                'requested_ip' => $ipAddress,
            ]);

            $this->auditService->log(
                action: 'AUTH_PASSWORD_RESET_REQUESTED',
                entityType: 'PasswordResetRequest',
                entityId: $created->id,
                after: [
                    'user_id' => $user->id,
                    'username' => $user->username,
                    'delivery_mode' => 'ADMIN_ASSISTED',
                ],
                actorId: $user->id,
                cooperativeId: $user->cooperative_id
            );

            return $created;
        });

        $admins = $this->findNotifiableAdmins($user);
        foreach ($admins as $admin) {
            $admin->notify(new PasswordResetRequestNotification(
                requestId: $resetRequest->id,
                targetUserId: $user->id,
                username: $user->username,
                fullName: $user->full_name,
                cooperativeId: $user->cooperative_id
            ));
        }
    }

    private function findNotifiableAdmins(UserModel $targetUser): Collection
    {
        if ($targetUser->cooperative_id && !$targetUser->hasRole('SYSTEM_ADMIN')) {
            $coopOwners = UserModel::where('status', 'ACTIVE')
                ->where('cooperative_id', $targetUser->cooperative_id)
                ->where('id', '!=', $targetUser->id)
                ->whereHas('roles', fn ($q) => $q->where('code', 'HTX_OWNER'))
                ->get();

            if ($coopOwners->isNotEmpty()) {
                return $coopOwners;
            }
        }

        return UserModel::where('status', 'ACTIVE')
            ->where('id', '!=', $targetUser->id)
            ->whereHas('roles', fn ($q) => $q->where('code', 'SYSTEM_ADMIN'))
            ->get();
    }

    private function assertCanManageTargetUser(UserModel $actor, UserModel $targetUser): void
    {
        $isSystemAdmin = $actor->hasRole('SYSTEM_ADMIN');

        if ($isSystemAdmin) {
            return;
        }

        $actorCoopId = $this->tenantContext->getCooperativeId() ?: $actor->cooperative_id;
        if (!$actorCoopId || $targetUser->cooperative_id !== $actorCoopId) {
            throw new DomainException(
                'Bạn không có quyền đặt lại mật khẩu tài khoản thuộc Hợp tác xã khác.',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        $targetUser->loadMissing('roles');
        $targetHasPrivilegedRole = $targetUser->roles->contains(
            fn ($r) => in_array(strtoupper((string) $r->code), RoleModel::PRIVILEGED_GLOBAL_OR_COUNCIL_ROLES, true)
        );

        if ($targetHasPrivilegedRole) {
            throw new DomainException(
                'Bạn không có quyền đặt lại mật khẩu tài khoản Quản trị hệ thống hoặc Hội đồng OCOP độc lập.',
                'FORBIDDEN_PRIVILEGE_ESCALATION',
                null,
                403
            );
        }
    }

    private function isEmailDeliveryConfigured(): bool
    {
        $mailer = (string) config('mail.default', 'log');

        if (in_array($mailer, ['log', 'array', ''], true)) {
            return false;
        }

        if ($mailer === 'smtp') {
            $host = (string) config('mail.mailers.smtp.host', '');
            $username = (string) config('mail.mailers.smtp.username', '');

            if ($host === '' || $host === '127.0.0.1' && $username === '') {
                return false;
            }

            if ($username === '' || str_contains($username, 'your-coop-email')) {
                return false;
            }
        }

        return true;
    }

    private function generateTemporaryPassword(): string
    {
        $upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
        $lower = 'abcdefghjkmnpqrstuvwxyz';
        $digits = '23456789';

        $chars = [
            $upper[random_int(0, strlen($upper) - 1)],
            $upper[random_int(0, strlen($upper) - 1)],
            $lower[random_int(0, strlen($lower) - 1)],
            $lower[random_int(0, strlen($lower) - 1)],
            $digits[random_int(0, strlen($digits) - 1)],
            $digits[random_int(0, strlen($digits) - 1)],
        ];

        $pool = $upper.$lower.$digits;
        for ($i = 0; $i < 4; $i++) {
            $chars[] = $pool[random_int(0, strlen($pool) - 1)];
        }

        shuffle($chars);

        return implode('', $chars);
    }
}
