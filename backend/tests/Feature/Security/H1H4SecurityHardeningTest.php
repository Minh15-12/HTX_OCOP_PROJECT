<?php

namespace Tests\Feature\Security;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CouncilLevelModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluationSessionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class H1H4SecurityHardeningTest extends TestCase
{
    private function createCoop(string $suffix): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_SEC_'.$suffix,
            'legal_name' => 'HTX Bảo mật '.$suffix,
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithRole(string $roleCode, ?string $coopId, array $permissionCodes = []): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        foreach ($permissionCodes as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Security']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'sec_'.strtolower($roleCode).'_'.Str::random(5),
            'email' => 'sec_'.Str::random(6).'@test.local',
            'password' => Hash::make('password123'),
            'full_name' => 'User '.$roleCode,
            'cooperative_id' => $coopId,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_h1_htx_owner_cannot_assign_council_member_role(): void
    {
        $coop = $this->createCoop('H1A');
        $owner = $this->createUserWithRole('HTX_OWNER', $coop->id, ['USER.CREATE', 'USER.UPDATE']);
        RoleModel::firstOrCreate(
            ['code' => 'COUNCIL_MEMBER'],
            ['id' => (string) Str::uuid(), 'name' => 'Council Member']
        );

        $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/users', [
                'username' => 'fake_council_'.Str::random(4),
                'email' => 'fake_council_'.Str::random(4).'@test.local',
                'password' => 'StrongPass123!',
                'full_name' => 'Fake Council Member',
                'role_code' => 'COUNCIL_MEMBER',
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN_PRIVILEGE_ESCALATION');
    }

    public function test_h1_assign_evaluators_blocks_same_cooperative_conflict_of_interest(): void
    {
        $coop = $this->createCoop('H1B');
        $chair = $this->createUserWithRole('AUTHORITY', null, ['OCOP_EVALUATION.CONSOLIDATE', 'OCOP_EVALUATION.READ']);
        $sameCoopEvaluator = $this->createUserWithRole('COUNCIL_MEMBER', $coop->id, ['OCOP_EVALUATION.SCORE']);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-H1B-'.Str::random(4),
            'name' => 'Test Version H1B',
            'status' => 'PUBLISHED',
        ]);
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-H1B-'.Str::random(4),
            'product_name' => 'Sản phẩm H1B',
            'category' => 'FRESH',
            'unit' => 'KG',
            'status' => 'ACTIVE',
        ]);
        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-H1B-'.Str::random(4),
            'application_type' => 'NEW',
            'status' => 'SUBMITTED',
        ]);
        $level = CouncilLevelModel::firstOrCreate(
            ['code' => 'PROVINCE_TEST_H1B'],
            ['id' => (string) Str::uuid(), 'name' => 'Cấp Tỉnh Test', 'sort_order' => 1]
        );
        $session = EvaluationSessionModel::create([
            'id' => (string) Str::uuid(),
            'application_id' => $app->id,
            'council_level_id' => $level->id,
            'session_date' => now()->toDateString(),
            'status' => 'OPEN',
        ]);

        $this->actingAs($chair, 'sanctum')
            ->withHeader('X-Cooperative-ID', $coop->id)
            ->postJson("/api/v1/ocop/evaluation-sessions/{$session->id}/assignments", [
                'evaluators' => [
                    ['evaluator_id' => $sameCoopEvaluator->id, 'role' => 'MEMBER'],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_EVALUATOR_CONFLICT_OF_INTEREST');
    }

    public function test_h2_htx_owner_cannot_manage_global_ocop_criteria_or_national_agrochemical_catalog(): void
    {
        $coop = $this->createCoop('H2');
        $owner = $this->createUserWithRole('HTX_OWNER', $coop->id, ['OCOP_CRITERIA.READ', 'AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);

        $this->assertFalse($owner->hasPermission('OCOP_CRITERIA.MANAGE'));

        $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/ocop/criteria-versions', [
                'version_code' => 'OCOP-EVIL-2026',
                'name' => 'Tampered Criteria',
            ])
            ->assertStatus(403);

        $this->actingAs($owner, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/versions/import-preview', [
                'ingredients' => [
                    ['canonical_name' => 'Mancozeb', 'regulatory_status' => 'BANNED'],
                ],
            ])
            ->assertStatus(403);
    }

    public function test_h3_update_cooperative_rejects_html_angle_brackets(): void
    {
        $coop = $this->createCoop('H3');
        $owner = $this->createUserWithRole('HTX_OWNER', $coop->id, ['COOPERATIVE.UPDATE']);

        $this->actingAs($owner, 'sanctum')
            ->putJson('/api/v1/cooperatives/my-cooperative', [
                'display_name' => 'HTX <img src=x onerror=alert(1)>',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_FAILED')
            ->assertJsonStructure(['error' => ['details' => ['display_name']]]);

        $this->actingAs($owner, 'sanctum')
            ->putJson('/api/v1/cooperatives/my-cooperative', [
                'legal_name' => 'HTX <script>alert(1)</script>',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'VALIDATION_FAILED')
            ->assertJsonStructure(['error' => ['details' => ['legal_name']]]);
    }

    public function test_h4_trusted_proxies_defaults_to_empty_and_ignores_spoofed_headers(): void
    {
        $bootstrapContent = file_get_contents(base_path('bootstrap/app.php'));
        $this->assertStringContainsString("env('TRUSTED_PROXIES', '')", $bootstrapContent);
        $this->assertStringNotContainsString('HEADER_X_FORWARDED_HOST', $bootstrapContent);

        $dockerfile = file_get_contents(dirname(base_path()).'/frontend/Dockerfile');
        $this->assertStringNotContainsString('$proxy_add_x_forwarded_for', $dockerfile);
        $this->assertStringContainsString('proxy_set_header X-Forwarded-For $remote_addr;', $dockerfile);

        // Verify runtime Symfony request behavior when no trusted proxies are configured
        Request::setTrustedProxies([], Request::HEADER_X_FORWARDED_FOR);
        $req = Request::create('/api/v1/auth/login', 'POST', [], [], [], [
            'REMOTE_ADDR' => '198.51.100.10',
            'HTTP_X_FORWARDED_FOR' => '203.0.113.99',
        ]);
        $this->assertSame('198.51.100.10', $req->getClientIp());
    }
}
