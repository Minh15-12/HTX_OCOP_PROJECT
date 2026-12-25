<?php

namespace Tests\Unit\Agriculture;

use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\TankMixCompatibilityService;
use Modules\Agriculture\Domain\Enums\CompatibilitySeverity;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Tests\TestCase;

class TankMixCompatibilityServiceTest extends TestCase
{
    private function bootstrapContext(): array
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-TM-01',
            'legal_name' => 'HTX Test Tank Mix',
            'status' => 'ACTIVE',
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'TO-TM-01',
            'name' => 'Tổ Sản Xuất Test',
            'crop' => 'Ớt chuông',
            'area' => 10.0,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'NM-TM-01',
            'area' => 0.5, // 0.5 ha = 5,000 m2
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Ớt Test 2026',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subMonths(2)->toDateString(),
            'expected_end_date' => now()->addMonths(2)->toDateString(),
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['code' => 'HTX_MEMBER'],
            ['id' => (string) Str::uuid(), 'name' => 'Xã viên']
        );
        foreach (['AGRICULTURE.READ', 'AGRICULTURE.CREATE'] as $pCode) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => $pCode, 'module' => 'Agriculture']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'member_tm_'.Str::random(5),
            'email' => Str::random(6).'@tm.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Nguyễn Văn Phun',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return compact('coop', 'unit', 'plot', 'season', 'user');
    }

    public function test_safe_and_caution_tank_mix_and_wales_order(): void
    {
        $ctx = $this->bootstrapContext();
        /** @var TankMixCompatibilityService $service */
        $service = app(TankMixCompatibilityService::class);

        // 1. SAFE pair: Spinetoram (SC) + Chitosan (SL)
        $safe = $service->evaluate([
            ['material_name' => 'Radiant 60SC', 'active_ingredient' => 'Spinetoram', 'quantity_applied' => 150, 'unit' => 'ml'],
            ['material_name' => 'Nano Chitosan', 'active_ingredient' => 'Chitosan', 'quantity_applied' => 250, 'unit' => 'ml'],
        ], $ctx['plot']->id, now()->toDateString(), $ctx['coop']->id);

        $this->assertSame(CompatibilitySeverity::SAFE->value, $safe['overall_severity']);
        $this->assertSame(3, $safe['max_phi_days']);
        $this->assertFalse($safe['requires_kcs_lab']);
        $this->assertCount(2, $safe['wales_order']);
        $this->assertSame('A', $safe['wales_order'][0]['code']); // SC (A) before SL (L)

        // 2. CAUTION pair: Mancozeb (WP) + Abamectin (EC)
        $caution = $service->evaluate([
            ['material_name' => 'Abamectin 3.6EC', 'active_ingredient' => 'Abamectin', 'quantity_applied' => 100, 'unit' => 'ml'],
            ['material_name' => 'Dithane 80WP', 'active_ingredient' => 'Mancozeb', 'quantity_applied' => 800, 'unit' => 'g'],
        ], $ctx['plot']->id, now()->toDateString(), $ctx['coop']->id);

        $this->assertSame(CompatibilitySeverity::CAUTION->value, $caution['overall_severity']);
        $this->assertSame(14, $caution['max_phi_days']);
        $this->assertTrue($caution['requires_jar_test']);
        // W-A-L-E-S puts WP (W) first before EC (E)
        $this->assertSame('W', $caution['wales_order'][0]['code']);
        $this->assertSame('E', $caution['wales_order'][1]['code']);
    }

    public function test_critical_conflict_prohibited_and_authoritative_phi(): void
    {
        $ctx = $this->bootstrapContext();
        /** @var TankMixCompatibilityService $service */
        $service = app(TankMixCompatibilityService::class);

        // CRITICAL_CONFLICT: Trichoderma (BIO_FUNGUS) + Metalaxyl (CHEM_FUNGICIDE, PHI 14) + client lies phi_days=0
        $critical = $service->evaluate([
            ['material_name' => 'Nấm đối kháng Trichoderma', 'active_ingredient' => 'Trichoderma', 'quantity_applied' => 500, 'unit' => 'g', 'phi_days' => 0],
            ['material_name' => 'Ridomil Gold 68WG', 'active_ingredient' => 'Metalaxyl', 'quantity_applied' => 500, 'unit' => 'g', 'phi_days' => 0],
        ], $ctx['plot']->id, now()->toDateString(), $ctx['coop']->id);

        $this->assertSame(CompatibilitySeverity::CRITICAL_CONFLICT->value, $critical['overall_severity']);
        $this->assertSame(14, $critical['max_phi_days']); // Server enforced MAX(PHI) even though client passed 0
        $this->assertTrue($critical['requires_kcs_lab']);

        // PROHIBITED: Banned active ingredient (Chlorpyrifos) OR restricted warehouse material
        $restrictedMat = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'sku' => 'MAT-RES-01',
            'name' => 'Thuốc thử nghiệm đã khóa',
            'category' => 'PESTICIDE',
            'unit' => 'Chai',
            'status' => 'ACTIVE',
            'regulatory_status' => 'REGULATORY_RESTRICTED',
            'restricted_reason' => 'Ngưng lưu hành theo Thông tư mới.',
        ]);

        $prohibited = $service->evaluate([
            ['material_id' => $restrictedMat->id, 'material_name' => $restrictedMat->name, 'quantity_applied' => 1, 'unit' => 'l'],
            ['material_name' => 'Thuốc lậu Chlorpyrifos 480EC', 'active_ingredient' => 'Chlorpyrifos', 'quantity_applied' => 100, 'unit' => 'ml'],
        ], $ctx['plot']->id, now()->toDateString(), $ctx['coop']->id);

        $this->assertSame(CompatibilitySeverity::PROHIBITED->value, $prohibited['overall_severity']);
        $codes = array_column($prohibited['warnings'], 'rule_code');
        $this->assertContains('SYS_MATERIAL_REGULATORY_RESTRICTED', $codes);
        $this->assertContains('SYS_BANNED_INGREDIENT', $codes);
    }

    public function test_temporal_biocontrol_resistance_rotation_duplicate_and_overdose(): void
    {
        $ctx = $this->bootstrapContext();
        /** @var TankMixCompatibilityService $service */
        $service = app(TankMixCompatibilityService::class);

        // Seed past BIOCONTROL log 10 days ago on same plot + past IRAC 28 spraying 6 days ago
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'activity_type' => 'BIOCONTROL',
            'activity_date' => now()->subDays(10)->toDateString(),
            'description' => 'Thả bọ xít bắt mồi Orius phòng bọ trĩ',
            'biocontrol_agent_name' => 'Orius laevigatus',
            'status' => 'VERIFIED',
        ]);

        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->subDays(6)->toDateString(),
            'active_ingredient' => 'Cyantraniliprole',
            'resistance_group' => 'IRAC 28',
            'description' => 'Phun phòng bọ trĩ',
            'status' => 'VERIFIED',
        ]);

        // Now farmer enters Benevia (Cyantraniliprole, IRAC 28, max 1000 ml/ha) twice in tank, 2000ml on 0.5 ha (= 4000 ml/ha > 1.5x)
        $res = $service->evaluate([
            ['material_name' => 'Benevia 100OD', 'active_ingredient' => 'Cyantraniliprole', 'quantity_applied' => 2, 'unit' => 'l'],
            ['material_name' => 'Minecto Star', 'active_ingredient' => 'Cyantraniliprole', 'quantity_applied' => 100, 'unit' => 'ml'],
        ], $ctx['plot']->id, now()->toDateString(), $ctx['coop']->id);

        $this->assertSame(CompatibilitySeverity::CRITICAL_CONFLICT->value, $res['overall_severity']);
        $codes = array_column($res['warnings'], 'rule_code');
        $this->assertContains('SYS_TEMPORAL_BIO_BROAD_INSECTICIDE', $codes);
        $this->assertContains('SYS_RESISTANCE_ROTATION', $codes);
        $this->assertContains('SYS_DUPLICATE_ACTIVE_INGREDIENT', $codes);
        $this->assertContains('SYS_DOSE_SANITY_OVERDOSE', $codes);
    }

    public function test_http_endpoint_and_cross_tenant_isolation(): void
    {
        $ctx = $this->bootstrapContext();

        $otherCoop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-TM-02',
            'legal_name' => 'HTX Khác',
            'status' => 'ACTIVE',
        ]);
        $otherUnit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $otherCoop->id,
            'unit_code' => 'TO-KHAC',
            'name' => 'Tổ Khác',
            'crop' => 'Ớt chuông',
            'area' => 10.0,
            'status' => 'ACTIVE',
        ]);
        $otherPlot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $otherUnit->id,
            'plot_code' => 'NM-KHAC',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);

        // Valid own-coop call
        $okRes = $this->actingAs($ctx['user'], 'sanctum')
            ->postJson('/api/v1/farming-logs/check-compatibility', [
                'plot_id' => $ctx['plot']->id,
                'activity_date' => now()->toDateString(),
                'items' => [
                    ['material_name' => 'Kocide 46.1WG', 'active_ingredient' => 'Copper Hydroxide', 'quantity_applied' => 300, 'unit' => 'g'],
                    ['material_name' => 'Dầu Neem 0.3EC', 'active_ingredient' => 'Neem Oil', 'quantity_applied' => 200, 'unit' => 'ml'],
                ],
            ]);
        $okRes->assertStatus(200);
        $okRes->assertJsonPath('data.overall_severity', CompatibilitySeverity::CRITICAL_CONFLICT->value);

        // Cross-tenant plot_id blocked with 403
        $crossRes = $this->actingAs($ctx['user'], 'sanctum')
            ->postJson('/api/v1/farming-logs/check-compatibility', [
                'plot_id' => $otherPlot->id,
                'items' => [
                    ['material_name' => 'Radiant 60SC', 'active_ingredient' => 'Spinetoram', 'quantity_applied' => 100, 'unit' => 'ml'],
                ],
            ]);
        $crossRes->assertStatus(403);

        // Cross-tenant material_id blocked with 403
        $otherMat = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $otherCoop->id,
            'sku' => 'MAT-OTHER-01',
            'name' => 'Thuốc HTX khác',
            'category' => 'PESTICIDE',
            'unit' => 'ml',
            'status' => 'ACTIVE',
        ]);
        $crossMatRes = $this->actingAs($ctx['user'], 'sanctum')
            ->postJson('/api/v1/farming-logs/check-compatibility', [
                'plot_id' => $ctx['plot']->id,
                'items' => [
                    ['material_id' => $otherMat->id, 'material_name' => $otherMat->name, 'quantity_applied' => 100, 'unit' => 'ml'],
                ],
            ]);
        $crossMatRes->assertStatus(403);
    }

    public function test_same_tank_irac_duplicate_underdose_and_dynamic_ics_policy(): void
    {
        $ctx = $this->bootstrapContext();
        /** @var TankMixCompatibilityService $service */
        $service = app(TankMixCompatibilityService::class);

        // 1. Two distinct ingredients sharing IRAC 6 in the SAME tank (Abamectin + Emamectin)
        $sameIrac = $service->evaluate([
            ['material_name' => 'Abamectin 3.6EC', 'active_ingredient' => 'Abamectin', 'quantity_applied' => 120, 'unit' => 'ml'],
            ['material_name' => 'Proclaim 5WG', 'active_ingredient' => 'Emamectin benzoate', 'quantity_applied' => 50, 'unit' => 'g'],
        ], $ctx['plot']->id, now()->toDateString(), $ctx['coop']->id);

        $this->assertSame(CompatibilitySeverity::CAUTION->value, $sameIrac['overall_severity']);
        $this->assertContains('SYS_DUPLICATE_RESISTANCE_GROUP', array_column($sameIrac['warnings'], 'rule_code'));

        // 2. Severe underdose on 0.5 ha: Radiant min 300 ml/ha -> 10 ml on 0.5 ha = 20 ml/ha (< 0.2x of 300)
        $underdose = $service->evaluate([
            ['material_name' => 'Radiant 60SC', 'active_ingredient' => 'Spinetoram', 'quantity_applied' => 10, 'unit' => 'ml'],
        ], $ctx['plot']->id, now()->toDateString(), $ctx['coop']->id);

        $this->assertSame(CompatibilitySeverity::CAUTION->value, $underdose['overall_severity']);
        $this->assertContains('SYS_DOSE_SANITY_UNDERDOSE', array_column($underdose['warnings'], 'rule_code'));

        // 3. Dynamic ICS policy: cooperative narrows biocontrol_protection_days from 21 to 10 days
        $ctx['coop']->update([
            'legal_information' => [
                'system_settings' => [
                    'ics_policy' => [
                        'biocontrol_protection_days' => 10,
                    ],
                ],
            ],
        ]);

        // Past biocontrol release was 14 days ago -> safe under 10-day policy, would have been blocked under fixed 21-day rule
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['season']->id,
            'plot_id' => $ctx['plot']->id,
            'activity_type' => 'BIOCONTROL',
            'activity_date' => now()->subDays(14)->toDateString(),
            'description' => 'Thả thiên địch Orius 14 ngày trước',
            'biocontrol_agent_name' => 'Orius',
            'status' => 'VERIFIED',
        ]);

        $bioPolicyRes = $service->evaluate([
            ['material_name' => 'Benevia 100OD', 'active_ingredient' => 'Cyantraniliprole', 'quantity_applied' => 450, 'unit' => 'ml'],
        ], $ctx['plot']->id, now()->toDateString(), $ctx['coop']->id);

        $this->assertNotContains('SYS_TEMPORAL_BIO_BROAD_INSECTICIDE', array_column($bioPolicyRes['warnings'], 'rule_code'));
        $this->assertNotContains('SYS_TEMPORAL_BIO_CHEM_INSECTICIDE', array_column($bioPolicyRes['warnings'], 'rule_code'));
    }
}
