<?php

namespace Tests\Feature\Agriculture;

use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\FarmingLogPrecheckService;
use Modules\Agriculture\Domain\ValueObjects\IcsPolicyConfig;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class IcsWorkflowGuardsAndGpsCorrectionTest extends TestCase
{
    private function makePngDataUrl(): string
    {
        $img = imagecreatetruecolor(16, 16);
        for ($y = 0; $y < 16; $y++) {
            for ($x = 0; $x < 16; $x++) {
                imagesetpixel($img, $x, $y, imagecolorallocate($img, ($x * 13) % 255, ($y * 17) % 255, 120));
            }
        }
        ob_start();
        imagepng($img);
        $bytes = ob_get_clean();
        imagedestroy($img);

        return 'data:image/png;base64,'.base64_encode((string) $bytes);
    }

    private function createUser(CooperativeModel $coop, string $roleCode, array $permCodes): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );
        foreach ($permCodes as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => explode('.', $code)[0]]
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }
        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => strtolower($roleCode).'_'.Str::random(6),
            'full_name' => $roleCode.' User',
            'email' => strtolower($roleCode).'.'.Str::random(6).'@htx.vn',
            'password' => Hash::make('Secret123!'),
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_gps_correction_recalculates_distance_and_red_verify_requires_notes_even_when_dismissed(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-GPS-FIX',
            'legal_name' => 'HTX GPS Fix',
            'status' => 'ACTIVE',
        ]);
        $coopOther = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-GPS-OTH',
            'legal_name' => 'HTX Other Tenant',
            'status' => 'ACTIVE',
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'TO-GPS',
            'name' => 'Tổ GPS',
            'crop' => 'Ớt chuông',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);
        $otherUnit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopOther->id,
            'unit_code' => 'TO-OTH',
            'name' => 'Tổ Khác',
            'crop' => 'Ớt chuông',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'NM-GPS-01',
            'area' => 1.0,
            'status' => 'ACTIVE',
            'geometry_geojson' => [
                'type' => 'Polygon',
                'coordinates' => [[
                    [108.45800, 11.94000],
                    [108.45900, 11.94000],
                    [108.45900, 11.94100],
                    [108.45800, 11.94100],
                    [108.45800, 11.94000],
                ]],
            ],
        ]);
        $otherPlot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $otherUnit->id,
            'plot_code' => 'NM-OTH-01',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Đông Xuân GPS',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subDays(10)->toDateString(),
            'expected_end_date' => now()->addDays(60)->toDateString(),
            'status' => 'ACTIVE',
        ]);
        $otherSeason = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $otherUnit->id,
            'name' => 'Vụ Khác Tenant',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subDays(10)->toDateString(),
            'expected_end_date' => now()->addDays(60)->toDateString(),
            'status' => 'ACTIVE',
        ]);

        $farmer = $this->createUser($coop, 'HTX_STAFF', ['AGRICULTURE.READ', 'AGRICULTURE.CREATE', 'AGRICULTURE.UPDATE', 'AGRICULTURE.LOG.CREATE']);
        $officer = $this->createUser($coop, 'AGRICULTURE_OFFICER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE', 'AGRICULTURE.LOG.VERIFY']);

        // Create a spraying log FAR outside the polygon -> RED (gps_boundary FAIL)
        $createRes = $this->actingAs($farmer, 'sanctum')->postJson('/api/v1/farming-logs', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'CARE',
            'activity_date' => now()->toDateString(),
            'description' => 'Chăm sóc đứng xa thửa đất',
            'gps_latitude' => 11.95000,
            'gps_longitude' => 108.47000,
            'attachment_reference' => [$this->makePngDataUrl()],
        ])->assertStatus(201);

        $logId = $createRes->json('data.id');
        $this->assertSame('RED', $createRes->json('data.ics_risk_tier'));
        $this->assertGreaterThan(150, (float) $createRes->json('data.gps_distance_to_edge_meters'));

        // Verify pending_by_season reports only current tenant's season
        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $otherSeason->id,
            'plot_id' => $otherPlot->id,
            'activity_type' => 'CARE',
            'activity_date' => now()->toDateString(),
            'status' => 'SUBMITTED',
        ]);
        $summaryRes = $this->actingAs($officer, 'sanctum')->getJson('/api/v1/farming-logs/pending-summary')->assertStatus(200);
        $bySeason = $summaryRes->json('data.pending_by_season');
        $this->assertCount(1, $bySeason);
        $this->assertSame($season->id, $bySeason[0]['crop_season_id']);
        $this->assertSame(1, $bySeason[0]['pending_count']);

        // Attempting to verify RED log with FAIL checks WITHOUT notes (even with dismissed_checks) -> 422
        $this->actingAs($officer, 'sanctum')->postJson("/api/v1/farming-logs/{$logId}/verify", [
            'dismissed_checks' => ['gps_boundary'],
        ])->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_RED_OVERRIDE_REASON_REQUIRED');

        // Reject then correct with GPS inside the polygon -> recalculates distance to 0 and exits RED
        $this->actingAs($officer, 'sanctum')->postJson("/api/v1/farming-logs/{$logId}/reject", [
            'rejection_reason' => 'GPS lệch quá xa ranh thửa đất',
        ])->assertStatus(200);

        $correctedRes = $this->actingAs($farmer, 'sanctum')->postJson("/api/v1/farming-logs/{$logId}/correct", [
            'activity_date' => now()->toDateString(),
            'description' => 'Đã đứng lại trong thửa và lấy GPS chuẩn',
            'gps_latitude' => 11.94050,
            'gps_longitude' => 108.45850,
            'correction_reason' => 'Lấy lại đúng tọa độ GPS tại thửa đất',
        ])->assertStatus(200);

        $this->assertEquals(0.0, (float) $correctedRes->json('data.gps_distance_to_edge_meters'));
        $this->assertTrue((bool) $correctedRes->json('data.is_gps_verified'));
        $this->assertSame('GREEN', $correctedRes->json('data.ics_risk_tier'));

        // Verify now succeeds normally without red override note
        $this->actingAs($officer, 'sanctum')->postJson("/api/v1/farming-logs/{$logId}/verify")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'VERIFIED');
    }

    public function test_policy_spraying_yellow_lane_does_not_deduct_technical_score(): void
    {
        $log = new FarmingLogModel([
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->toDateString(),
            'gps_latitude' => 11.9405,
            'gps_longitude' => 108.4585,
            'gps_distance_to_edge_meters' => 0.0,
            'compatibility_status' => 'SAFE',
            'is_external_purchase' => false,
            'phi_days' => 0,
            'attachment_reference' => ['photo1.jpg'],
            'created_at' => now(),
        ]);

        $precheck = app(FarmingLogPrecheckService::class)->evaluate($log, IcsPolicyConfig::fromArray([
            'force_spraying_yellow_lane' => true,
        ]), ['attachment_count' => 1]);

        $this->assertSame('YELLOW', $precheck['ics_risk_tier']);
        $this->assertSame(100, $precheck['score']);

        $policyCheck = collect($precheck['checks'])->firstWhere('code', 'policy_spraying_review');
        $this->assertNotNull($policyCheck);
        $this->assertTrue((bool) ($policyCheck['is_policy_gate'] ?? false));
    }
}
