<?php

namespace Tests\Feature;

use App\Shared\Infrastructure\Models\IdempotencyKeyModel;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class Phase0SecurityHardeningTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->artisan('db:seed', ['--class' => 'SystemReferenceSeeder']);
    }

    private function createCoopUser(string $roleCode, ?CooperativeModel $coop = null): array
    {
        $coop = $coop ?: CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-P0-'.Str::random(5),
            'legal_name' => 'HTX Kiểm Thử Bảo Mật '.Str::random(4),
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::where('code', $roleCode)->firstOrFail();

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'p0_'.strtolower($roleCode).'_'.Str::random(4),
            'email' => 'p0_'.Str::random(6).'@htxtest.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Test User '.$roleCode,
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);
        $token = $user->createToken('test')->plainTextToken;

        return [
            'coop' => $coop,
            'user' => $user,
            'token' => $token,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    public function test_t01_previously_crashing_500_endpoints_now_succeed(): void
    {
        $owner = $this->createCoopUser('HTX_OWNER');
        $coop = $owner['coop'];

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PU-P0-01',
            'name' => 'Vùng Nhà Kính Thử Nghiệm',
            'crop' => 'Ớt chuông Sweet Palermo',
            'area' => 2.5,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'THUA-P0-01',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Đông Xuân P0',
            'crop' => 'Ớt chuông Sweet Palermo',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-06-30',
            'status' => 'ACTIVE',
        ]);

        // 1. CropSeasonService::bulkAllocatePlots
        $bulkResp = $this->withHeaders($owner['headers'])
            ->postJson("/api/v1/crop-seasons/{$season->id}/plots/bulk", [
                'plot_ids' => [$plot->id],
                'planting_date' => '2026-01-10',
            ]);
        $bulkResp->assertStatus(201)->assertJsonPath('success', true);
        $this->assertDatabaseHas('crop_season_plots', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
        ]);

        // 2. LotService::splitLot
        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-04-01',
            'quantity' => 100.0,
            'unit' => 'KG',
            'kcs_status' => 'PASSED',
        ]);

        $lot = LotModel::create([
            'id' => (string) Str::uuid(),
            'harvest_id' => $harvest->id,
            'lot_code' => 'LOT-P0-'.Str::random(5),
            'quantity' => 100.0,
            'unit' => 'KG',
            'status' => 'CREATED',
        ]);

        $splitResp = $this->withHeaders($owner['headers'])
            ->postJson("/api/v1/lots/{$lot->id}/split", [
                'split_items' => [
                    ['quantity' => 60, 'packaging_type' => 'Hộp 500g'],
                    ['quantity' => 38, 'packaging_type' => 'Thùng 5kg'],
                ],
                'tare_loss_kg' => 2.0,
            ]);
        $splitResp->assertStatus(201)->assertJsonPath('success', true);
        $this->assertDatabaseHas('lot_transformations', [
            'parent_lot_id' => $lot->id,
        ]);

        // 3. EvidenceController::updateMetadata (uses OcopApplicationModel::toDomainEntity)
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-P0-'.Str::random(4),
            'product_name' => 'Ớt Palermo P0',
            'category' => 'AGRICULTURE',
            'status' => 'ACTIVE',
        ]);
        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-P0-'.Str::random(4),
            'name' => 'Tiêu chí P0',
            'status' => 'PUBLISHED',
        ]);
        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-P0-'.Str::random(4),
            'status' => 'DRAFT',
        ]);
        $evidence = EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'application_id' => $app->id,
            'title' => 'Tài liệu cũ',
            'evidence_type' => 'CERTIFICATE',
            'status' => 'UPLOADED',
        ]);

        $patchResp = $this->withHeaders($owner['headers'])
            ->patchJson("/api/v1/ocop/evidences/{$evidence->id}", [
                'title' => 'Tài liệu VietGAP đã cập nhật',
            ]);
        $patchResp->assertStatus(200)->assertJsonPath('data.title', 'Tài liệu VietGAP đã cập nhật');
        $this->assertDatabaseHas('evidences', [
            'id' => $evidence->id,
            'title' => 'Tài liệu VietGAP đã cập nhật',
        ]);
    }

    public function test_t02_user_privilege_escalation_cross_tenant_and_token_revocation_on_lock(): void
    {
        $ownerA = $this->createCoopUser('HTX_OWNER');
        $ownerB = $this->createCoopUser('HTX_OWNER');
        $staffA = $this->createCoopUser('HTX_STAFF', $ownerA['coop']);

        // Non-SYSTEM_ADMIN cannot create SYSTEM_ADMIN user
        $createSysAdmin = $this->withHeaders($ownerA['headers'])
            ->postJson('/api/v1/users', [
                'username' => 'evil_sysadmin',
                'email' => 'evil@htxtest.vn',
                'password' => 'Secret123!',
                'full_name' => 'Evil Escalation',
                'role_code' => 'SYSTEM_ADMIN',
            ]);
        $createSysAdmin->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN_PRIVILEGE_ESCALATION');

        // Owner A cannot create user in Coop B
        $crossCreate = $this->withHeaders($ownerA['headers'])
            ->postJson('/api/v1/users', [
                'username' => 'cross_user',
                'email' => 'cross@htxtest.vn',
                'password' => 'Secret123!',
                'full_name' => 'Cross Tenant',
                'role_code' => 'HTX_STAFF',
                'cooperative_id' => $ownerB['coop']->id,
            ]);
        $crossCreate->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        // Owner A cannot escalate existing user to SYSTEM_ADMIN
        $escalate = $this->withHeaders($ownerA['headers'])
            ->putJson("/api/v1/users/{$staffA['user']->id}", [
                'role_code' => 'SYSTEM_ADMIN',
            ]);
        $escalate->assertStatus(403)->assertJsonPath('error.code', 'FORBIDDEN_PRIVILEGE_ESCALATION');

        // Owner A cannot lock user in Coop B
        $crossLock = $this->withHeaders($ownerA['headers'])
            ->patchJson("/api/v1/users/{$ownerB['user']->id}/status");
        $crossLock->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        // Locking staff A revokes all Sanctum tokens immediately
        $this->assertGreaterThan(0, $staffA['user']->tokens()->count());
        $lockResp = $this->withHeaders($ownerA['headers'])
            ->patchJson("/api/v1/users/{$staffA['user']->id}/status");
        $lockResp->assertStatus(200)->assertJsonPath('data.status', 'LOCKED');
        $this->assertEquals(0, $staffA['user']->tokens()->count());
    }

    public function test_t02_rbac_closes_crops_settings_audit_reports_documents_criteria_and_submit(): void
    {
        $owner = $this->createCoopUser('HTX_OWNER');
        $storekeeper = $this->createCoopUser('STOREKEEPER', $owner['coop']);
        $preparer = $this->createCoopUser('OCOP_PREPARER', $owner['coop']);

        // Storekeeper blocked from crops mutations, system settings, audit, reports export, documents, criteria
        $this->actingAs($storekeeper['user'], 'sanctum')->postJson('/api/v1/crops', [
            'crop_code' => 'C-UNAUTH',
            'name' => 'Unauthorized Crop',
            'category' => 'VEGETABLE',
        ])->assertStatus(403);

        $this->actingAs($storekeeper['user'], 'sanctum')->putJson('/api/v1/system-settings', [
            'service_fee_rate' => 99,
        ])->assertStatus(403);

        $this->actingAs($storekeeper['user'], 'sanctum')->getJson('/api/v1/permissions')->assertStatus(403);
        $this->actingAs($storekeeper['user'], 'sanctum')->getJson('/api/v1/audit-logs/verify/hash-chain')->assertStatus(403);
        $this->actingAs($storekeeper['user'], 'sanctum')->getJson('/api/v1/reports/dashboard')->assertStatus(403);
        $this->actingAs($storekeeper['user'], 'sanctum')->getJson('/api/v1/reports/export/members')->assertStatus(403);
        $this->actingAs($storekeeper['user'], 'sanctum')->postJson('/api/v1/ocop/criteria-versions', [
            'version_code' => 'X-1',
            'name' => 'Unauthorized',
        ])->assertStatus(403);

        // AuditLogController cannot bypass tenant filter with ?cooperative_id=other_coop
        $otherCoop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-OTHER-'.Str::random(4),
            'legal_name' => 'HTX Khác',
            'status' => 'ACTIVE',
        ]);
        $this->actingAs($owner['user'], 'sanctum')
            ->getJson('/api/v1/audit-logs?cooperative_id='.$otherCoop->id)
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->actingAs($owner['user'], 'sanctum')
            ->getJson('/api/v1/reports/dashboard?cooperative_id='.$otherCoop->id)
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        // OCOP_PREPARER blocked from legal OCOP submission & FinalDecision reject
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $owner['coop']->id,
            'product_code' => 'SP-SOD-'.Str::random(4),
            'product_name' => 'Ớt SoD Test',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);
        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-SOD-'.Str::random(4),
            'name' => 'Tiêu chí SoD',
            'status' => 'PUBLISHED',
        ]);
        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $owner['coop']->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-SOD-'.Str::random(4),
            'status' => 'DRAFT',
        ]);

        $this->actingAs($preparer['user'], 'sanctum')
            ->postJson("/api/v1/ocop/applications/{$app->id}/submit")
            ->assertStatus(403);

        $this->actingAs($preparer['user'], 'sanctum')
            ->postJson("/api/v1/ocop/applications/{$app->id}/reject", ['reason' => 'Unauthorized reject'])
            ->assertStatus(403);

        // Authoritative DB RBAC check: revoking AUDIT.READ from HTX_OWNER immediately returns 403
        $ownerRole = RoleModel::where('code', 'HTX_OWNER')->firstOrFail();
        $auditReadPermId = PermissionModel::where('code', 'AUDIT.READ')->value('id');
        $ownerRole->permissions()->detach($auditReadPermId);

        $this->actingAs($owner['user']->fresh(['roles.permissions']), 'sanctum')
            ->getJson('/api/v1/audit-logs')
            ->assertStatus(403);
    }

    public function test_t03_idempotency_keys_are_isolated_across_tenants(): void
    {
        $ownerA = $this->createCoopUser('HTX_OWNER');
        $accountantA = $this->createCoopUser('ACCOUNTANT', $ownerA['coop']);
        $ownerB = $this->createCoopUser('HTX_OWNER');
        $accountantB = $this->createCoopUser('ACCOUNTANT', $ownerB['coop']);

        $txA = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ownerA['coop']->id,
            'voucher_number' => 'PT-IDEM-A',
            'transaction_type' => 'INCOME',
            'amount' => 1000000,
            'transaction_date' => '2026-06-01',
            'category' => 'Bán nông sản',
            'description' => 'Thu tiền A',
            'payer_payee' => 'Khách A',
            'status' => 'DRAFT',
            'created_by' => $accountantA['user']->id,
        ]);

        $txB = CashTransactionModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ownerB['coop']->id,
            'voucher_number' => 'PT-IDEM-B',
            'transaction_type' => 'INCOME',
            'amount' => 2500000,
            'transaction_date' => '2026-06-01',
            'category' => 'Bán nông sản',
            'description' => 'Thu tiền B',
            'payer_payee' => 'Khách B',
            'status' => 'DRAFT',
            'created_by' => $accountantB['user']->id,
        ]);

        $sharedKey = (string) Str::uuid();

        $respA = $this->actingAs($ownerA['user'], 'sanctum')
            ->withHeader('Idempotency-Key', $sharedKey)
            ->postJson("/api/v1/cash-transactions/{$txA->id}/approve");
        $respA->assertStatus(200)->assertJsonPath('data.status', 'APPROVED');

        $respB = $this->actingAs($ownerB['user'], 'sanctum')
            ->withHeader('Idempotency-Key', $sharedKey)
            ->postJson("/api/v1/cash-transactions/{$txB->id}/approve");
        $respB->assertStatus(200)->assertJsonPath('data.status', 'APPROVED');

        // Verify Tenant B got its own txB response (not Tenant A's cached txA)
        $this->assertEquals($txA->id, $respA->json('data.id'));
        $this->assertEquals($txB->id, $respB->json('data.id'));
        $this->assertEquals('APPROVED', $txA->fresh()->status);
        $this->assertEquals('APPROVED', $txB->fresh()->status);
        $this->assertEquals(2, IdempotencyKeyModel::where('idempotency_key', $sharedKey)->count());
    }

    public function test_t04_get_document_generate_blocked_refresh_rotates_token_must_change_password_and_health_sanitized(): void
    {
        $owner = $this->createCoopUser('HTX_OWNER');
        $fakeId = (string) Str::uuid();

        // 1. State-mutating GET /documents/generate/form-* is removed (405 Method Not Allowed)
        $this->withHeaders($owner['headers'])
            ->getJson("/api/v1/documents/generate/form-01/{$fakeId}")
            ->assertStatus(405);

        // 2. Sanitized /health does not expose php_version or laravel_version
        $healthResp = $this->getJson('/api/v1/health');
        $this->assertArrayNotHasKey('php_version', $healthResp->json('data.environment'));
        $this->assertArrayNotHasKey('laravel_version', $healthResp->json('data.environment'));
        $this->assertArrayNotHasKey('connection', $healthResp->json('data.services.database'));

        // 3. POST /auth/refresh issues new token and revokes previous token
        app('auth')->forgetGuards();
        $oldToken = $owner['token'];
        $refreshResp = $this->withHeaders(['Authorization' => "Bearer {$oldToken}", 'Accept' => 'application/json'])
            ->postJson('/api/v1/auth/refresh');
        $refreshResp->assertStatus(200);
        $newToken = $refreshResp->json('data.token');
        $this->assertNotEmpty($newToken);
        $this->assertNotEquals($oldToken, $newToken);

        // Previous personal_access_tokens count is 1 (only the rotated token remains)
        $this->assertEquals(1, $owner['user']->tokens()->count());

        // 4. must_change_password = true blocks business endpoints until password is changed
        $owner['user']->update(['must_change_password' => true]);
        app('auth')->forgetGuards();

        $this->withHeaders(['Authorization' => "Bearer {$newToken}", 'Accept' => 'application/json'])
            ->getJson('/api/v1/members')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'PASSWORD_CHANGE_REQUIRED');

        $this->withHeaders(['Authorization' => "Bearer {$newToken}", 'Accept' => 'application/json'])
            ->postJson('/api/v1/auth/change-password', [
                'current_password' => 'password123',
                'new_password' => 'NewSecret123!',
                'new_password_confirmation' => 'NewSecret123!',
            ])->assertStatus(200);

        app('auth')->forgetGuards();
        $this->withHeaders(['Authorization' => "Bearer {$newToken}", 'Accept' => 'application/json'])
            ->getJson('/api/v1/members')
            ->assertStatus(200);
    }
}
