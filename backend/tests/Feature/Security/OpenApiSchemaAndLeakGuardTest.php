<?php

namespace Tests\Feature\Security;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

/**
 * Automated OpenAPI Schema Contract & Sensitive-Field Leak Guard (Standard #6).
 *
 * Verifies:
 *  1. Scramble generates a valid OpenAPI 3.x document covering core HTX-OCOP routes.
 *  2. Core authenticated endpoints NEVER serialize sensitive fields (password, totp_secret,
 *     totp_recovery_codes, remember_token) or raw SQLSTATE strings anywhere in JSON payloads.
 */
class OpenApiSchemaAndLeakGuardTest extends TestCase
{
    use RefreshDatabase;

    private const FORBIDDEN_KEYS = [
        'password',
        'totp_secret',
        'totp_recovery_codes',
        'remember_token',
    ];

    private function createAdminWithPopulatedSecrets(): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-OAPI-'.Str::upper(Str::random(4)),
            'legal_name' => 'HTX Kiểm Thử Hợp Đồng OpenAPI',
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['code' => 'SYSTEM_ADMIN'],
            ['id' => (string) Str::uuid(), 'name' => 'SYSTEM_ADMIN', 'display_name' => 'System Admin']
        );

        $perms = [
            'USER.READ', 'MEMBER.READ', 'INVENTORY.READ', 'FINANCE.READ',
            'OCOP_DOSSIER.READ', 'AUDIT.READ', 'REPORT.READ',
        ];
        foreach ($perms as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => explode('.', $code)[0]]
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $plainSecretMarker = 'JBSWY3DPEHPK3PXP_LEAK_CANARY';
        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => 'oapi_admin_'.Str::lower(Str::random(5)),
            'email' => 'oapi_admin_'.Str::lower(Str::random(5)).'@htx.vn',
            'full_name' => 'Quản trị kiểm thử OpenAPI',
            'password' => Hash::make('CanaryPass@2026'),
            'status' => 'ACTIVE',
            'totp_secret' => Crypt::encryptString($plainSecretMarker),
            'totp_enabled_at' => now(),
            'totp_recovery_codes' => json_encode([Hash::make('AAAA-BBBB')]),
        ]);
        $user->roles()->sync([$role->id]);

        $token = $user->createToken('oapi_guard')->plainTextToken;

        return [
            'user' => $user,
            'token' => $token,
            'canary' => $plainSecretMarker,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    /**
     * Recursively assert no forbidden keys or secret substrings appear anywhere in payload.
     */
    private function assertNoSensitiveLeak(mixed $payload, string $canary, string $endpoint): void
    {
        if (is_array($payload)) {
            foreach ($payload as $key => $value) {
                if (is_string($key)) {
                    $this->assertNotContains(
                        strtolower($key),
                        self::FORBIDDEN_KEYS,
                        "Forbidden sensitive key '{$key}' leaked in response from {$endpoint}"
                    );
                }
                $this->assertNoSensitiveLeak($value, $canary, $endpoint);
            }
        } elseif (is_string($payload)) {
            $this->assertStringNotContainsString($canary, $payload, "Canary secret leaked in {$endpoint}");
            $this->assertStringNotContainsString('SQLSTATE[', $payload, "Raw SQLSTATE leaked in {$endpoint}");
        }
    }

    public function test_scramble_openapi_document_is_valid_and_exposes_core_paths(): void
    {
        $ctx = $this->createAdminWithPopulatedSecrets();

        $resp = $this->actingAs($ctx['user'], 'sanctum')->get('/docs/api.json');
        $resp->assertStatus(200);

        $spec = $resp->json();
        $this->assertIsArray($spec);
        $this->assertArrayHasKey('openapi', $spec);
        $this->assertStringStartsWith('3.', (string) $spec['openapi']);
        $this->assertArrayHasKey('paths', $spec);

        $paths = array_keys($spec['paths']);
        foreach (['/auth/login', '/auth/2fa/status', '/members', '/ocop/applications', '/stock-issues', '/cash-transactions'] as $requiredSuffix) {
            $found = false;
            foreach ($paths as $path) {
                if (str_ends_with($path, $requiredSuffix)) {
                    $found = true;
                    break;
                }
            }
            $this->assertTrue($found, "OpenAPI spec must document endpoint matching '{$requiredSuffix}'");
        }
    }

    public function test_core_api_endpoints_never_leak_sensitive_user_secrets_or_sqlstate(): void
    {
        $ctx = $this->createAdminWithPopulatedSecrets();

        $endpoints = [
            '/api/v1/auth/me',
            '/api/v1/auth/2fa/status',
            '/api/v1/users',
            '/api/v1/members',
            '/api/v1/materials',
            '/api/v1/cash-transactions',
            '/api/v1/ocop/applications',
            '/api/v1/audit-logs',
        ];

        foreach ($endpoints as $endpoint) {
            $resp = $this->withHeaders($ctx['headers'])->getJson($endpoint);
            $this->assertSame(
                200,
                $resp->getStatusCode(),
                "Expected HTTP 200 for {$endpoint}, got {$resp->getStatusCode()}"
            );

            $json = $resp->json();
            $this->assertIsArray($json);
            $this->assertTrue($json['success'] ?? false, "Envelope 'success' must be true on {$endpoint}");
            $this->assertNoSensitiveLeak($json, $ctx['canary'], $endpoint);
        }
    }
}
