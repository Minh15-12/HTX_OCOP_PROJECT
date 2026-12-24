<?php

namespace Tests\Feature\Security;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Application\Services\TotpService;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

/**
 * OWASP ASVS V2.2 (Account Lockout), V2.8 (RFC 6238 TOTP 2FA), and V3.4 / V4.2 (HttpOnly Auth Cookie + CSRF Guard).
 */
class AuthCookieLockoutAndTwoFactorTest extends TestCase
{
    use RefreshDatabase;

    private function createActiveUser(string $roleCode = 'HTX_OWNER'): UserModel
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-AUTH-'.Str::upper(Str::random(4)),
            'legal_name' => 'HTX Kiểm Thử Xác Thực',
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode, 'display_name' => $roleCode, 'description' => $roleCode]
        );

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'auth_sec_'.Str::lower(Str::random(5)),
            'email' => 'auth_sec_'.Str::lower(Str::random(5)).'@htx.vn',
            'password' => Hash::make('StrongPass@2026'),
            'full_name' => 'Người Dùng Kiểm Thử Bảo Mật',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->sync([$role->id]);

        return $user;
    }

    public function test_login_sets_httponly_cookie_and_cookie_authenticates_with_csrf_guard(): void
    {
        $user = $this->createActiveUser();
        $cookieName = (string) config('security.auth_cookie.name', 'htx_ocop_auth');

        $loginResp = $this->postJson('/api/v1/auth/login', [
            'username' => $user->username,
            'password' => 'StrongPass@2026',
            'remember' => true,
        ]);

        $loginResp->assertStatus(200)
            ->assertJsonPath('data.requires_2fa', false);

        $authCookie = collect($loginResp->headers->getCookies())
            ->first(fn ($c) => $c->getName() === $cookieName);

        $this->assertNotNull($authCookie, 'Login response must set HttpOnly auth cookie');
        $this->assertTrue($authCookie->isHttpOnly());
        $this->assertSame('lax', strtolower((string) $authCookie->getSameSite()));
        $plainToken = (string) $authCookie->getValue();
        $this->assertNotEmpty($plainToken);

        // 1. Safe GET request authenticates using ONLY HttpOnly cookie (no Authorization header)
        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $plainToken)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(200)
            ->assertJsonPath('data.username', $user->username);

        // 2. State-changing POST with cookie but missing X-Requested-With is blocked by CSRF guard (403)
        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $plainToken)
            ->post('/api/v1/auth/logout', [], ['Accept' => 'application/json'])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ERR_CSRF_VALIDATION_FAILED');

        // 3. State-changing POST with cookie + X-Requested-With but untrusted Origin is blocked (403)
        $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $plainToken)
            ->withHeaders([
                'X-Requested-With' => 'XMLHttpRequest',
                'Origin' => 'https://evil-attacker.example',
            ])
            ->postJson('/api/v1/auth/logout')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ERR_CSRF_VALIDATION_FAILED');

        // 4. Legitimate same-origin SPA POST with cookie + X-Requested-With succeeds and clears cookie
        $logoutResp = $this->flushHeaders()
            ->withCredentials()
            ->withUnencryptedCookie($cookieName, $plainToken)
            ->withHeaders([
                'X-Requested-With' => 'XMLHttpRequest',
                'Origin' => 'http://localhost:3000',
            ])
            ->postJson('/api/v1/auth/logout');

        $logoutResp->assertStatus(200);
        $expiredCookie = collect($logoutResp->headers->getCookies())
            ->first(fn ($c) => $c->getName() === $cookieName);
        $this->assertNotNull($expiredCookie);
        $this->assertLessThanOrEqual(time(), $expiredCookie->getExpiresTime());
    }

    public function test_account_lockout_triggers_after_consecutive_failed_logins_and_resets_after_expiry(): void
    {
        config([
            'security.lockout.max_attempts' => 3,
            'security.lockout.duration_minutes' => 15,
        ]);

        $user = $this->createActiveUser();

        // Attempts 1 & 2 -> 401 INVALID_CREDENTIALS
        for ($i = 1; $i <= 2; $i++) {
            $this->postJson('/api/v1/auth/login', [
                'username' => $user->username,
                'password' => 'WrongPassword123',
            ])->assertStatus(401)
                ->assertJsonPath('error.code', 'INVALID_CREDENTIALS');
        }

        // Attempt 3 -> 423 ACCOUNT_LOCKED
        $this->postJson('/api/v1/auth/login', [
            'username' => $user->username,
            'password' => 'WrongPassword123',
        ])->assertStatus(423)
            ->assertJsonPath('error.code', 'ACCOUNT_LOCKED');

        $this->assertDatabaseHas('audit_events', [
            'action' => 'AUTH_ACCOUNT_LOCKED',
            'entity_id' => $user->id,
        ]);

        // Even correct password is blocked while locked
        $this->postJson('/api/v1/auth/login', [
            'username' => $user->username,
            'password' => 'StrongPass@2026',
        ])->assertStatus(423)
            ->assertJsonPath('error.code', 'ACCOUNT_LOCKED');

        // Once lockout expires, valid password logs in and resets counters
        $user->update(['locked_until' => now()->subMinute()]);

        $this->postJson('/api/v1/auth/login', [
            'username' => $user->username,
            'password' => 'StrongPass@2026',
        ])->assertStatus(200);

        $fresh = $user->fresh();
        $this->assertSame(0, (int) $fresh->failed_login_attempts);
        $this->assertNull($fresh->locked_until);
    }

    public function test_totp_2fa_enrollment_login_challenge_replay_prevention_recovery_code_and_disable(): void
    {
        $user = $this->createActiveUser('SYSTEM_ADMIN');
        $token = $user->createToken('auth_2fa_test')->plainTextToken;
        $headers = ['Authorization' => "Bearer {$token}", 'Accept' => 'application/json'];

        // 1. Initial status
        $this->withHeaders($headers)
            ->getJson('/api/v1/auth/2fa/status')
            ->assertStatus(200)
            ->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.recommended_for_role', true);

        // 2. Setup generates secret + otpauth URI and encrypts secret at rest
        $setupResp = $this->withHeaders($headers)
            ->postJson('/api/v1/auth/2fa/setup')
            ->assertStatus(200);

        $secret = (string) $setupResp->json('data.secret');
        $uri = (string) $setupResp->json('data.otpauth_uri');
        $this->assertNotEmpty($secret);
        $this->assertStringStartsWith('otpauth://totp/', $uri);

        $storedSecret = (string) $user->fresh()->totp_secret;
        $this->assertNotSame($secret, $storedSecret, 'TOTP secret must be encrypted at rest');

        // 3. Confirm enrollment with current password + live RFC 6238 code
        /** @var TotpService $totp */
        $totp = app(TotpService::class);
        $liveCode = $totp->generateCode($secret);

        $confirmResp = $this->withHeaders($headers)
            ->postJson('/api/v1/auth/2fa/confirm', [
                'current_password' => 'StrongPass@2026',
                'code' => $liveCode,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.enabled', true);

        $recoveryCodes = $confirmResp->json('data.recovery_codes');
        $this->assertIsArray($recoveryCodes);
        $this->assertCount(8, $recoveryCodes);

        // 4. Login without OTP returns requires_2fa = true and issues NO token / NO cookie
        $challengeResp = $this->postJson('/api/v1/auth/login', [
            'username' => $user->username,
            'password' => 'StrongPass@2026',
        ])->assertStatus(200)
            ->assertJsonPath('data.requires_2fa', true)
            ->assertJsonPath('data.token', null);

        $cookieName = (string) config('security.auth_cookie.name', 'htx_ocop_auth');
        $this->assertNull(
            collect($challengeResp->headers->getCookies())->first(fn ($c) => $c->getName() === $cookieName)
        );

        // 5. Replaying the exact same TOTP code used at confirm time is rejected (ASVS V2.8 replay defense)
        $this->postJson('/api/v1/auth/login', [
            'username' => $user->username,
            'password' => 'StrongPass@2026',
            'totp_code' => $liveCode,
        ])->assertStatus(401)
            ->assertJsonPath('error.code', 'INVALID_2FA_CODE');

        // 6. Login using a one-time recovery code succeeds and burns that code
        $firstRecovery = (string) $recoveryCodes[0];
        $this->postJson('/api/v1/auth/login', [
            'username' => $user->username,
            'password' => 'StrongPass@2026',
            'recovery_code' => $firstRecovery,
        ])->assertStatus(200)
            ->assertJsonPath('data.requires_2fa', false)
            ->assertJsonPath('data.user.two_factor_enabled', true);

        // Reusing the burned recovery code fails
        $this->postJson('/api/v1/auth/login', [
            'username' => $user->username,
            'password' => 'StrongPass@2026',
            'recovery_code' => $firstRecovery,
        ])->assertStatus(401)
            ->assertJsonPath('error.code', 'INVALID_2FA_CODE');

        // 7. Disable 2FA using another recovery code + password
        $secondRecovery = (string) $recoveryCodes[1];
        $this->withHeaders($headers)
            ->postJson('/api/v1/auth/2fa/disable', [
                'current_password' => 'StrongPass@2026',
                'recovery_code' => $secondRecovery,
            ])->assertStatus(200)
            ->assertJsonPath('data.enabled', false);

        $this->assertNull($user->fresh()->totp_enabled_at);
        $this->assertNull($user->fresh()->totp_secret);
    }
}
