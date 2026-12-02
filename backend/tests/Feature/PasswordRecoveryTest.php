<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PasswordResetRequestModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Notification\Domain\Notifications\PasswordResetRequestNotification;
use Modules\Notification\Domain\Notifications\ResetPasswordMailNotification;
use Tests\TestCase;

class PasswordRecoveryTest extends TestCase
{
    private function createCooperative(string $name = 'HTX Test'): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_'.Str::random(5),
            'legal_name' => $name,
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithRole(
        ?CooperativeModel $cooperative,
        string $roleCode,
        array $permissionCodes = [],
        string $status = 'ACTIVE'
    ): UserModel {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        foreach ($permissionCodes as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Identity']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => strtolower($roleCode).'_'.Str::random(5),
            'email' => strtolower($roleCode).'_'.Str::random(5).'@htx.vn',
            'password' => Hash::make('oldPassword123'),
            'full_name' => 'Test '.$roleCode,
            'cooperative_id' => $cooperative?->id,
            'status' => $status,
        ]);

        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_tier1_forgot_password_creates_internal_request_and_notifies_same_tenant_owners(): void
    {
        Notification::fake();
        config(['mail.default' => 'log']);

        $coopA = $this->createCooperative('HTX A');
        $coopB = $this->createCooperative('HTX B');

        $ownerA = $this->createUserWithRole($coopA, 'HTX_OWNER', ['USER.READ', 'USER.UPDATE']);
        $ownerB = $this->createUserWithRole($coopB, 'HTX_OWNER', ['USER.READ', 'USER.UPDATE']);
        $staffA = $this->createUserWithRole($coopA, 'HTX_STAFF');

        $response = $this->postJson('/api/v1/auth/forgot-password', [
            'identifier' => $staffA->username,
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('success', true);

        $this->assertDatabaseHas('password_reset_requests', [
            'user_id' => $staffA->id,
            'cooperative_id' => $coopA->id,
            'status' => 'PENDING',
        ]);

        Notification::assertSentTo($ownerA, PasswordResetRequestNotification::class);
        Notification::assertNotSentTo($ownerB, PasswordResetRequestNotification::class);

        $this->assertDatabaseHas('audit_events', [
            'action' => 'AUTH_PASSWORD_RESET_REQUESTED',
            'cooperative_id' => $coopA->id,
        ]);
    }

    public function test_forgot_password_is_anti_enumeration_for_unknown_or_locked_users(): void
    {
        Notification::fake();
        config(['mail.default' => 'log']);

        $coop = $this->createCooperative('HTX Enum');
        $lockedUser = $this->createUserWithRole($coop, 'HTX_STAFF', [], 'LOCKED');

        $resUnknown = $this->postJson('/api/v1/auth/forgot-password', [
            'identifier' => 'non_existent_user_xyz',
        ]);
        $resLocked = $this->postJson('/api/v1/auth/forgot-password', [
            'identifier' => $lockedUser->username,
        ]);

        $resUnknown->assertStatus(200);
        $resLocked->assertStatus(200);
        $this->assertSame($resUnknown->json('message'), $resLocked->json('message'));
        $this->assertSame(0, PasswordResetRequestModel::count());
        Notification::assertNothingSent();
    }

    public function test_admin_reset_password_sets_temp_password_revokes_tokens_resolves_request_and_forces_change(): void
    {
        config(['mail.default' => 'log']);

        $coop = $this->createCooperative('HTX Reset');
        $owner = $this->createUserWithRole($coop, 'HTX_OWNER', ['USER.READ', 'USER.UPDATE']);
        $staff = $this->createUserWithRole($coop, 'HTX_STAFF');

        // Existing token before reset
        $oldToken = $staff->createToken('old_session')->plainTextToken;
        $this->assertSame(1, $staff->tokens()->count());

        // Pending request created
        $this->postJson('/api/v1/auth/forgot-password', ['identifier' => $staff->username])->assertStatus(200);

        $resetRes = $this->actingAs($owner, 'sanctum')
            ->postJson("/api/v1/users/{$staff->id}/reset-password");

        $resetRes->assertStatus(200);
        $resetRes->assertJsonPath('success', true);
        $resetRes->assertJsonPath('data.must_change_password', true);

        $tempPassword = $resetRes->json('data.temporary_password');
        $this->assertNotEmpty($tempPassword);
        $this->assertGreaterThanOrEqual(8, strlen($tempPassword));

        // Old Sanctum token must be revoked (clear actingAs guard cache from previous request)
        $this->assertSame(0, $staff->tokens()->count());
        app('auth')->forgetGuards();
        $this->withHeaders(['Authorization' => 'Bearer '.$oldToken])
            ->getJson('/api/v1/auth/me')
            ->assertStatus(401);

        // Request resolved in DB
        $this->assertDatabaseHas('password_reset_requests', [
            'user_id' => $staff->id,
            'status' => 'RESOLVED',
            'resolved_by' => $owner->id,
        ]);

        // Audit log must exist and MUST NOT leak temporary password
        $audit = AuditEventModel::where('action', 'USER_PASSWORD_RESET_BY_ADMIN')
            ->where('entity_id', $staff->id)
            ->first();
        $this->assertNotNull($audit);
        $this->assertStringNotContainsString($tempPassword, json_encode($audit->after_reference));

        // Staff logs in with temp password -> must_change_password = true
        $loginRes = $this->postJson('/api/v1/auth/login', [
            'username' => $staff->username,
            'password' => $tempPassword,
        ]);
        $loginRes->assertStatus(200);
        $loginRes->assertJsonPath('data.user.must_change_password', true);
        $newToken = $loginRes->json('data.token');

        // Staff changes password -> must_change_password cleared to false
        $changeRes = $this->withHeaders(['Authorization' => 'Bearer '.$newToken])
            ->postJson('/api/v1/auth/change-password', [
                'current_password' => $tempPassword,
                'new_password' => 'NewStrongPass99',
                'new_password_confirmation' => 'NewStrongPass99',
            ]);
        $changeRes->assertStatus(200);

        $staff->refresh();
        $this->assertFalse((bool) $staff->must_change_password);
    }

    public function test_admin_reset_enforces_tenant_isolation_rbac_and_privilege_escalation_guards(): void
    {
        $coopA = $this->createCooperative('HTX A');
        $coopB = $this->createCooperative('HTX B');

        $ownerA = $this->createUserWithRole($coopA, 'HTX_OWNER', ['USER.READ', 'USER.UPDATE']);
        $staffA = $this->createUserWithRole($coopA, 'HTX_STAFF');
        $staffB = $this->createUserWithRole($coopB, 'HTX_STAFF');
        $sysAdmin = $this->createUserWithRole(null, 'SYSTEM_ADMIN', ['USER.READ', 'USER.UPDATE']);

        // 1. Cross-tenant reset blocked
        $this->actingAs($ownerA, 'sanctum')
            ->postJson("/api/v1/users/{$staffB->id}/reset-password")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        // 2. HTX_OWNER cannot reset SYSTEM_ADMIN
        $this->actingAs($ownerA, 'sanctum')
            ->postJson("/api/v1/users/{$sysAdmin->id}/reset-password")
            ->assertStatus(403);

        // 3. HTX_STAFF without USER.UPDATE cannot reset anyone
        $this->actingAs($staffA, 'sanctum')
            ->postJson("/api/v1/users/{$ownerA->id}/reset-password")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN');

        // 4. Admin cannot self-reset via admin endpoint
        $this->actingAs($ownerA, 'sanctum')
            ->postJson("/api/v1/users/{$ownerA->id}/reset-password")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'SELF_RESET_NOT_ALLOWED');
    }

    public function test_tier2_smtp_email_reset_flow_and_token_security(): void
    {
        Notification::fake();
        config([
            'mail.default' => 'smtp',
            'mail.mailers.smtp.host' => 'smtp.htx-ocop.vn',
            'mail.mailers.smtp.username' => 'noreply@htx-ocop.vn',
        ]);

        $coop = $this->createCooperative('HTX SMTP');
        $user = $this->createUserWithRole($coop, 'HTX_STAFF');
        $user->update(['must_change_password' => true]);
        $user->createToken('active_session');

        // Capture raw token from fake notification
        $capturedToken = null;
        $this->postJson('/api/v1/auth/forgot-password', [
            'identifier' => $user->email,
        ])->assertStatus(200);

        Notification::assertSentTo(
            $user,
            ResetPasswordMailNotification::class,
            function (ResetPasswordMailNotification $notification) use (&$capturedToken) {
                $capturedToken = $notification->token;

                return true;
            }
        );

        $this->assertNotEmpty($capturedToken);

        // Wrong token rejected
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email,
            'token' => str_repeat('a', 64),
            'password' => 'ResetPass123!',
            'password_confirmation' => 'ResetPass123!',
        ])->assertStatus(422)->assertJsonPath('error.code', 'INVALID_RESET_TOKEN');

        // Valid token succeeds
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email,
            'token' => $capturedToken,
            'password' => 'ResetPass123!',
            'password_confirmation' => 'ResetPass123!',
        ])->assertStatus(200);

        // Old tokens revoked, must_change_password cleared, password updated
        $user->refresh();
        $this->assertFalse((bool) $user->must_change_password);
        $this->assertTrue(Hash::check('ResetPass123!', $user->password));
        $this->assertSame(0, $user->tokens()->count());

        // Replay of used token must fail
        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email,
            'token' => $capturedToken,
            'password' => 'AnotherPass123!',
            'password_confirmation' => 'AnotherPass123!',
        ])->assertStatus(422);
    }

    public function test_tier2_rejects_expired_reset_token(): void
    {
        $coop = $this->createCooperative('HTX Expiry');
        $user = $this->createUserWithRole($coop, 'HTX_STAFF');

        $rawToken = Str::random(64);
        DB::table('password_reset_tokens')->insert([
            'email' => strtolower($user->email),
            'token' => Hash::make($rawToken),
            'created_at' => now()->subMinutes(16),
        ]);

        $this->postJson('/api/v1/auth/reset-password', [
            'email' => $user->email,
            'token' => $rawToken,
            'password' => 'ResetPass123!',
            'password_confirmation' => 'ResetPass123!',
        ])->assertStatus(422)->assertJsonPath('error.code', 'RESET_TOKEN_EXPIRED');
    }

    public function test_password_reset_endpoint_enforces_rate_limiting(): void
    {
        config(['mail.default' => 'log']);

        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/v1/auth/forgot-password', [
                'identifier' => 'rate_limit_user',
            ])->assertStatus(200);
        }

        $this->postJson('/api/v1/auth/forgot-password', [
            'identifier' => 'rate_limit_user',
        ])->assertStatus(429)->assertJsonPath('error.code', 'TOO_MANY_REQUESTS');
    }
}
