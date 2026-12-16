<?php

namespace Tests\Feature\Agriculture;

use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Tests\TestCase;

class IcsTriageV2AlgorithmAndTenantTest extends TestCase
{
    private function makePatternPngDataUrl(bool $flipCornerPixel = false): string
    {
        $img = imagecreatetruecolor(32, 32);
        for ($y = 0; $y < 32; $y++) {
            for ($x = 0; $x < 32; $x++) {
                $v = (($x * 7 + $y * 11) % 200) + 25;
                $color = imagecolorallocate($img, $v, 255 - $v, ($x * 5) % 255);
                imagesetpixel($img, $x, $y, $color);
            }
        }
        if ($flipCornerPixel) {
            $c = imagecolorallocate($img, 12, 34, 56);
            imagesetpixel($img, 0, 0, $c);
        }
        ob_start();
        imagepng($img);
        $bytes = ob_get_clean();
        imagedestroy($img);

        return 'data:image/png;base64,'.base64_encode((string) $bytes);
    }

    private function setupFixture(): array
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-V2-A',
            'legal_name' => 'HTX Triage V2 A',
            'status' => 'ACTIVE',
        ]);
        $unitA = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'unit_code' => 'TO-V2-A',
            'name' => 'Tổ V2 A',
            'crop' => 'Ớt chuông',
            'area' => 10.0,
            'status' => 'ACTIVE',
        ]);
        $plotWithPolygon = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'plot_code' => 'NM-POLY-01',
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
        $plotNoPolygon = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'plot_code' => 'NM-NOPOLY-02',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        $seasonA = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'name' => 'Vụ V2 A',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subMonths(2)->toDateString(),
            'expected_end_date' => now()->addMonths(3)->toDateString(),
            'status' => 'ACTIVE',
        ]);

        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-V2-B',
            'legal_name' => 'HTX Triage V2 B',
            'status' => 'ACTIVE',
        ]);
        $unitB = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'unit_code' => 'TO-V2-B',
            'name' => 'Tổ V2 B',
            'crop' => 'Ớt chuông',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);
        $plotB = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitB->id,
            'plot_code' => 'NM-B1',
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
        $seasonB = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitB->id,
            'name' => 'Vụ V2 B',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subMonths(2)->toDateString(),
            'expected_end_date' => now()->addMonths(3)->toDateString(),
            'status' => 'ACTIVE',
        ]);

        $farmerRole = RoleModel::firstOrCreate(['code' => 'HTX_MEMBER'], ['id' => (string) Str::uuid(), 'name' => 'Xã viên']);
        $officerRole = RoleModel::firstOrCreate(['code' => 'AGRICULTURE_OFFICER'], ['id' => (string) Str::uuid(), 'name' => 'Kỹ sư']);

        foreach (['AGRICULTURE.READ', 'AGRICULTURE.CREATE', 'FARMING_LOG.READ', 'FARMING_LOG.CREATE'] as $code) {
            $perm = PermissionModel::firstOrCreate(['code' => $code], ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Agriculture']);
            $farmerRole->permissions()->syncWithoutDetaching([$perm->id]);
            $officerRole->permissions()->syncWithoutDetaching([$perm->id]);
        }
        foreach (['AGRICULTURE.UPDATE', 'FARMING_LOG.UPDATE'] as $code) {
            $perm = PermissionModel::firstOrCreate(['code' => $code], ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Agriculture']);
            $officerRole->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $farmerA = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'farmer_v2_'.Str::random(5),
            'email' => Str::random(5).'@v2.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Xã viên V2 A',
            'cooperative_id' => $coopA->id,
            'status' => 'ACTIVE',
        ]);
        $farmerA->roles()->attach($farmerRole->id);

        $officerA = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'officer_v2_'.Str::random(5),
            'email' => Str::random(5).'@v2.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Kỹ sư V2 A',
            'cooperative_id' => $coopA->id,
            'status' => 'ACTIVE',
        ]);
        $officerA->roles()->attach($officerRole->id);

        $officerB = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'officer_v2b_'.Str::random(5),
            'email' => Str::random(5).'@v2b.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Kỹ sư V2 B',
            'cooperative_id' => $coopB->id,
            'status' => 'ACTIVE',
        ]);
        $officerB->roles()->attach($officerRole->id);

        return compact('coopA', 'plotWithPolygon', 'plotNoPolygon', 'seasonA', 'coopB', 'plotB', 'seasonB', 'farmerA', 'officerA', 'officerB');
    }

    public function test_grace_period_offline_sync_gps_tiers_and_unverifiable_honesty(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local']);

        $ctx = $this->setupFixture();
        $photo = $this->makePatternPngDataUrl();

        // 1. Plot without GIS polygon -> gps_boundary must be UNVERIFIABLE (not false PASS), confidence MEDIUM
        $unverifRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotNoPolygon']->id,
                'activity_type' => 'WEEDING',
                'activity_date' => now()->subDay()->toDateString(), // Yesterday -> <= 48h from endOfDay()
                'description' => 'Làm cỏ thửa chưa vẽ ranh giới',
                'attachment_reference' => [$photo],
            ]);
        $unverifRes->assertStatus(201);
        $unverifRes->assertJsonPath('data.ics_risk_tier', 'GREEN');
        $unverifRes->assertJsonPath('data.is_backdated', false);
        $unverifRes->assertJsonPath('data.precheck_results.unverifiable_count', 1);
        $checks1 = collect($unverifRes->json('data.precheck_results.checks'));
        $this->assertSame('UNVERIFIABLE', $checks1->firstWhere('code', 'gps_boundary')['status']);
        $this->assertSame('PASS', $checks1->firstWhere('code', 'timestamp_grace')['status']);

        // 2. Mild GPS drift (~85m north of polygon edge, within 50..150m) -> YELLOW (WARN), NOT RED!
        $photo2 = $this->makePatternPngDataUrl(true);
        $mildGpsRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotWithPolygon']->id,
                'activity_type' => 'CARE',
                'activity_date' => now()->toDateString(),
                'description' => 'Tỉa lá lệch nhẹ GPS do mái nhà màng',
                'gps_lat' => 11.94176, // ~84m north of 11.94100
                'gps_lng' => 108.45850,
                'attachment_reference' => [$photo2],
            ]);
        $mildGpsRes->assertStatus(201);
        $mildGpsRes->assertJsonPath('data.ics_risk_tier', 'YELLOW');
        $checks2 = collect($mildGpsRes->json('data.precheck_results.checks'));
        $this->assertSame('WARN', $checks2->firstWhere('code', 'gps_boundary')['status']);

        // Also check dHash near-duplicate was detected between photo1 and photo2!
        $this->assertSame('WARN', $checks2->firstWhere('code', 'photo_evidence')['status']);
        $this->assertSame('DHASH', $checks2->firstWhere('code', 'photo_evidence')['metrics']['match_type']);

        // 3. Offline delayed sync: activity 4 days ago, captured on phone same day -> YELLOW (NOT RED!)
        $offlineRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotWithPolygon']->id,
                'activity_type' => 'WEEDING',
                'activity_date' => now()->subDays(4)->toDateString(),
                'client_captured_at' => now()->subDays(4)->setTime(16, 0)->toIso8601String(),
                'description' => 'Ghi ngoài đồng không mạng rồi đồng bộ sau',
                'gps_lat' => 11.94050,
                'gps_lng' => 108.45850,
            ]);
        $offlineRes->assertStatus(201);
        $offlineRes->assertJsonPath('data.ics_risk_tier', 'YELLOW');
        $checks3 = collect($offlineRes->json('data.precheck_results.checks'));
        $this->assertSame('WARN', $checks3->firstWhere('code', 'timestamp_grace')['status']);
        $this->assertTrue((bool) $checks3->firstWhere('code', 'timestamp_grace')['metrics']['is_offline_delayed_sync']);

        // 4. Severe manual backdating (> 144h, no client_captured_at) -> RED (FAIL)
        $severeRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotWithPolygon']->id,
                'activity_type' => 'WEEDING',
                'activity_date' => now()->subDays(8)->toDateString(),
                'description' => 'Ghi lùi quá sâu',
                'gps_lat' => 11.94050,
                'gps_lng' => 108.45850,
            ]);
        $severeRes->assertStatus(201);
        $severeRes->assertJsonPath('data.ics_risk_tier', 'RED');
        $checks4 = collect($severeRes->json('data.precheck_results.checks'));
        $this->assertSame('FAIL', $checks4->firstWhere('code', 'timestamp_grace')['status']);
    }

    public function test_configurable_yellow_red_thresholds_recalculation_and_tenant_isolation(): void
    {
        $ctx = $this->setupFixture();

        // Create a pending log in Coop A with ~84m GPS drift -> initially YELLOW (tol=50, red=150)
        $logA = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotWithPolygon']->id,
                'activity_type' => 'WEEDING',
                'activity_date' => now()->toDateString(),
                'gps_lat' => 11.94176,
                'gps_lng' => 108.45850,
            ])->assertStatus(201);
        $logAId = $logA->json('data.id');
        $this->assertSame('YELLOW', $logA->json('data.ics_risk_tier'));

        // Create a pending log in Coop B with ~84m GPS drift -> initially YELLOW
        $logB = $this->actingAs($ctx['officerB'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonB']->id,
                'plot_id' => $ctx['plotB']->id,
                'activity_type' => 'WEEDING',
                'activity_date' => now()->toDateString(),
                'gps_lat' => 11.94176,
                'gps_lng' => 108.45850,
            ])->assertStatus(201);
        $logBId = $logB->json('data.id');

        // 1. Cross-bound validation: gps_red_escalation_meters < gps_tolerance_meters -> 422
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->putJson('/api/v1/agriculture/ics-policy', [
                'gps_tolerance_meters' => 120,
                'gps_red_escalation_meters' => 80,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_ICS_POLICY_CROSS_BOUND');

        // 2. Farmer cannot update ICS policy (403)
        $this->actingAs($ctx['farmerA'], 'sanctum')
            ->putJson('/api/v1/agriculture/ics-policy', [
                'gps_tolerance_meters' => 120,
                'gps_red_escalation_meters' => 250,
            ])
            ->assertStatus(403);

        // 3. Officer A widens GPS tolerance to 120m (red 250m) & triggers recalculate-pending
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->putJson('/api/v1/agriculture/ics-policy', [
                'gps_tolerance_meters' => 120,
                'gps_red_escalation_meters' => 250,
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.gps_tolerance_meters', 120)
            ->assertJsonPath('data.gps_red_escalation_meters', 250);

        $recalc = $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/agriculture/ics-policy/recalculate-pending')
            ->assertStatus(200);
        $recalc->assertJsonPath('data.recalculated_count', 1);

        // Coop A log flipped to GREEN, Coop B log stayed YELLOW (Tenant Isolation)
        $this->assertDatabaseHas('farming_logs', ['id' => $logAId, 'ics_risk_tier' => 'GREEN']);
        $this->assertDatabaseHas('farming_logs', ['id' => $logBId, 'ics_risk_tier' => 'YELLOW']);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'ICS_POLICY_PENDING_RECALCULATED',
            'cooperative_id' => $ctx['coopA']->id,
        ]);
    }

    public function test_stock_quota_unit_conversion_false_positive_dismissal_and_signed_attachment_stream(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local']);

        $ctx = $this->setupFixture();

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coopA']->id,
            'sku' => 'MAT-UNIT-01',
            'name' => 'Radiant 60SC',
            'category' => 'PESTICIDE',
            'unit' => 'Lít',
            'usage_unit' => 'ml',
            'status' => 'ACTIVE',
            'safety_information' => ['active_ingredient' => 'Spinetoram', 'phi_days' => 3],
        ]);

        $issue = StockIssueModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coopA']->id,
            'issue_number' => 'XK-V2-001',
            'issue_date' => now()->subDays(2)->toDateString(),
            'crop_season_id' => $ctx['seasonA']->id,
            'status' => 'ISSUED',
            'total_amount' => 1000000,
            'created_by' => $ctx['officerA']->id,
        ]);
        StockIssueLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_issue_id' => $issue->id,
            'material_id' => $material->id,
            'quantity' => 2.0, // 2 Lít = 2000 ml
            'unit_price' => 500000,
            'line_amount' => 1000000,
        ]);

        $photo = $this->makePatternPngDataUrl();
        // Spray 250 ml against 2 Lít issued -> MUST PASS stock quota (250 <= 2000) and NOT emit Base64 in attachment_reference!
        $res = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotWithPolygon']->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => now()->toDateString(),
                'gps_lat' => 11.94176, // mild drift -> WARN gps_boundary
                'gps_lng' => 108.45850,
                'attachment_reference' => [$photo],
                'items' => [[
                    'material_id' => $material->id,
                    'material_name' => 'Radiant 60SC',
                    'quantity_applied' => 250,
                    'unit' => 'ml',
                ]],
            ])->assertStatus(201);

        $logId = $res->json('data.id');
        $checks = collect($res->json('data.precheck_results.checks'));
        $quotaCheck = $checks->firstWhere('code', 'stock_quota_reconciliation');
        $this->assertSame('PASS', $quotaCheck['status']);
        $this->assertSame(2000, (int) $quotaCheck['metrics']['issued_qty']);
        $this->assertSame(250, (int) $quotaCheck['metrics']['logged_qty']);

        // Also confirm cooperative warehouse pack unit (chai_1L -> 1000 ml) normalizes against ml
        $packMaterial = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coopA']->id,
            'sku' => 'MAT-PACK-1L',
            'name' => 'Neem Oil Sinh hoc 1L',
            'category' => 'PESTICIDE',
            'unit' => 'chai_1L',
            'status' => 'ACTIVE',
        ]);
        $packIssue = StockIssueModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coopA']->id,
            'issue_number' => 'XK-PACK-002',
            'issue_date' => now()->subDay()->toDateString(),
            'crop_season_id' => $ctx['seasonA']->id,
            'status' => 'ISSUED',
            'total_amount' => 400000,
            'created_by' => $ctx['officerA']->id,
        ]);
        StockIssueLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_issue_id' => $packIssue->id,
            'material_id' => $packMaterial->id,
            'quantity' => 2.0, // 2 x chai_1L = 2000 ml
            'unit_price' => 200000,
            'line_amount' => 400000,
        ]);
        $packRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotWithPolygon']->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => now()->toDateString(),
                'gps_lat' => 11.94050,
                'gps_lng' => 108.45850,
                'attachment_reference' => [$this->makePatternPngDataUrl()],
                'items' => [[
                    'material_id' => $packMaterial->id,
                    'material_name' => 'Neem Oil Sinh hoc 1L',
                    'quantity_applied' => 300,
                    'unit' => 'ml',
                ]],
            ])->assertStatus(201);
        $packQuota = collect($packRes->json('data.precheck_results.checks'))->firstWhere('code', 'stock_quota_reconciliation');
        $this->assertSame('PASS', $packQuota['status']);
        $this->assertSame(2000, (int) $packQuota['metrics']['issued_qty']);
        $this->assertSame(300, (int) $packQuota['metrics']['logged_qty']);

        // Verify attachment_reference returned signed streaming URL instead of raw Base64
        $streamUrl = $res->json('data.attachment_reference.0');
        $this->assertIsString($streamUrl);
        $this->assertStringStartsNotWith('data:', $streamUrl);
        $this->assertStringContainsString('/api/v1/farming-logs/attachments/', $streamUrl);

        // Fetch signed image URL cleanly
        $this->get($streamUrl)->assertStatus(200);

        // Tampered coop param on signed URL is rejected (403)
        $tamperedUrl = str_replace($ctx['coopA']->id, $ctx['coopB']->id, $streamUrl);
        $this->get($tamperedUrl)->assertStatus(403);

        // Officer verifies log while dismissing false-positive GPS warning -> persisted in ics_review_metadata & AuditLog
        $verifyRes = $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logId}/verify", [
                'notes' => 'Bác bỏ cờ GPS do nhiễu mái nhà màng',
                'dismissed_checks' => ['gps_boundary'],
            ])->assertStatus(200);

        $verifyRes->assertJsonPath('data.status', 'VERIFIED');
        $verifyRes->assertJsonPath('data.ics_review_metadata.dismissed_checks.0', 'gps_boundary');

        $saved = FarmingLogModel::findOrFail($logId);
        $this->assertSame(['gps_boundary'], $saved->ics_review_metadata['dismissed_checks']);

        // False-positive stats reflect dismissed gps_boundary = 1
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->getJson('/api/v1/agriculture/ics-policy')
            ->assertStatus(200)
            ->assertJsonPath('data.false_positive_stats.gps_boundary', 1);
    }

    public function test_external_pesticide_promote_map_recalculation_and_tenant_isolation(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local']);

        $ctx = $this->setupFixture();
        $photo = $this->makePatternPngDataUrl();

        // Farmer logs an external unknown pesticide in Coop A
        $logRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotWithPolygon']->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => now()->toDateString(),
                'is_external_purchase' => true,
                'gps_lat' => 11.94050,
                'gps_lng' => 108.45850,
                'attachment_reference' => [$photo],
                'items' => [
                    [
                        'material_name' => 'Sieubao 25WP (Mua ngoài)',
                        'item_type' => 'PESTICIDE',
                        'active_ingredient' => 'Flonicamid Extra',
                        'quantity_applied' => 200,
                        'unit' => 'g',
                        'phi_days' => 3,
                        'is_external_purchase' => true,
                    ],
                    [
                        'material_name' => 'GoldMancozeb 80WP',
                        'item_type' => 'PESTICIDE',
                        'active_ingredient' => 'Mancozeb La',
                        'quantity_applied' => 300,
                        'unit' => 'g',
                        'phi_days' => 5,
                        'is_external_purchase' => true,
                    ],
                ],
            ])->assertStatus(201);

        $item1Id = $logRes->json('data.items.0.id');
        $item2Id = $logRes->json('data.items.1.id');
        $this->assertTrue((bool) $logRes->json('data.items.0.is_unknown_material'));

        // Cross-tenant promotion attempt targeting Coop A item from Coop B officer MUST return 403
        $this->actingAs($ctx['officerB'], 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/ingredients/promote', [
                'canonical_name' => 'Flonicamid Extra',
                'default_phi_days' => 7,
                'farming_log_item_id' => $item1Id,
            ])->assertStatus(403);

        // Banned trade name in promote is blocked (422)
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/ingredients/promote', [
                'canonical_name' => 'Thuốc ngoài lạ',
                'aliases' => ['Carbofuran 3G'],
                'default_phi_days' => 14,
                'farming_log_item_id' => $item1Id,
            ])->assertStatus(422);

        // 1. Officer A promotes Item 1 as new cooperative ingredient + material -> updates item, PHI (14->21) & audit
        $promoteRes = $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/ingredients/promote', [
                'canonical_name' => 'Flonicamid Extra',
                'aliases' => ['Sieubao 25WP (Mua ngoài)'],
                'regulatory_status' => 'ALLOWED',
                'default_phi_days' => 21,
                'farming_log_item_id' => $item1Id,
                'create_material' => true,
                'material_name' => 'Sieubao 25WP (Mua ngoài)',
                'material_unit' => 'Gói',
            ])->assertStatus(201);

        $this->assertSame(21, (int) $promoteRes->json('data.resolved_farming_log.phi_days'));
        $this->assertDatabaseHas('farming_log_items', [
            'id' => $item1Id,
            'is_unknown_material' => false,
            'phi_days' => 21,
        ]);
        $this->assertDatabaseHas('materials', [
            'cooperative_id' => $ctx['coopA']->id,
            'name' => 'Sieubao 25WP (Mua ngoài)',
        ]);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'ICS_EXTERNAL_MATERIAL_RESOLVED',
            'cooperative_id' => $ctx['coopA']->id,
        ]);

        // 2. Officer A maps Item 2 ("GoldMancozeb 80WP") to existing national Mancozeb ingredient
        $mancozeb = \Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel::where('canonical_name', 'Mancozeb')->firstOrFail();
        $mapRes = $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/ingredients/promote', [
                'existing_ingredient_id' => $mancozeb->id,
                'aliases' => ['GoldMancozeb 80WP'],
                'farming_log_item_id' => $item2Id,
            ])->assertStatus(201);

        $this->assertDatabaseHas('farming_log_items', [
            'id' => $item2Id,
            'is_unknown_material' => false,
            'active_ingredient' => 'Mancozeb',
        ]);
        $this->assertSame($ctx['coopA']->id, $mapRes->json('data.cooperative_id'));
    }

    public function test_member_issued_materials_endpoint_and_material_ingredient_linkage_with_tenant_isolation(): void
    {
        $ctx = $this->setupFixture();

        $storeRole = RoleModel::firstOrCreate(['code' => 'STOREKEEPER'], ['id' => (string) Str::uuid(), 'name' => 'Thủ kho']);
        foreach (['INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.UPDATE'] as $code) {
            $perm = PermissionModel::firstOrCreate(['code' => $code], ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Inventory']);
            $storeRole->permissions()->syncWithoutDetaching([$perm->id]);
        }
        $storekeeperA = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'store_v2_'.Str::random(5),
            'email' => Str::random(5).'@store.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Thủ kho V2 A',
            'cooperative_id' => $ctx['coopA']->id,
            'status' => 'ACTIVE',
        ]);
        $storekeeperA->roles()->attach($storeRole->id);

        // 1. Linking active_ingredient_id on Material creation auto-enriches safety_information
        $abamectin = \Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel::where('canonical_name', 'Abamectin')->firstOrFail();
        $banned = \Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel::where('regulatory_status', 'BANNED')->firstOrFail();

        // Linking a BANNED ingredient must be blocked (422)
        $this->actingAs($storekeeperA, 'sanctum')
            ->postJson('/api/v1/materials', [
                'sku' => 'BVTV-BAN-01',
                'name' => 'Thuốc thử bị cấm',
                'category' => 'PESTICIDE',
                'unit' => 'chai_1L',
                'usage_unit' => 'ml',
                'conversion_factor' => 1000,
                'active_ingredient_id' => $banned->id,
            ])->assertStatus(422);

        // Linking a private ingredient of Coop B from Coop A must be blocked (403)
        $coopBPrivate = \Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel::create([
            'id' => (string) Str::uuid(),
            'catalog_version_id' => $abamectin->catalog_version_id,
            'cooperative_id' => $ctx['coopB']->id,
            'canonical_name' => 'CoopBPrivateAct',
            'normalized_name' => 'coopbprivateact',
            'regulatory_status' => 'ALLOWED',
            'category' => 'CHEMICAL',
            'default_phi_days' => 5,
            'is_active' => true,
        ]);
        $this->actingAs($storekeeperA, 'sanctum')
            ->postJson('/api/v1/materials', [
                'sku' => 'BVTV-X-TENANT',
                'name' => 'Thuốc chéo tenant',
                'category' => 'PESTICIDE',
                'unit' => 'chai_1L',
                'active_ingredient_id' => $coopBPrivate->id,
            ])->assertStatus(403);

        // Valid creation linked to national Abamectin
        $createMatRes = $this->actingAs($storekeeperA, 'sanctum')
            ->postJson('/api/v1/materials', [
                'sku' => 'BVTV-ABA-01',
                'name' => 'Abamectin 3.6EC Chai 1L',
                'category' => 'PESTICIDE',
                'unit' => 'chai_1L',
                'usage_unit' => 'ml',
                'conversion_factor' => 1000,
                'active_ingredient_id' => $abamectin->id,
                'safety_information' => ['dosage' => '15ml / bình 16L trừ bọ trĩ'],
            ])->assertStatus(201);

        $matId = $createMatRes->json('data.id');
        $this->assertSame($abamectin->id, $createMatRes->json('data.active_ingredient_id'));
        $this->assertSame('Abamectin', $createMatRes->json('data.safety_information.active_ingredient'));
        $this->assertSame(7, (int) $createMatRes->json('data.safety_information.phi_days'));

        // 2. Seed an approved stock issue of 1 chai_1L (= 1000 ml) + batch for Coop A
        $issue = StockIssueModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coopA']->id,
            'issue_number' => 'PXK-TEST-ABA-01',
            'issue_date' => now()->format('Y-m-d'),
            'crop_season_id' => $ctx['seasonA']->id,
            'status' => 'APPROVED',
            'total_amount' => 250000,
            'created_by' => $ctx['officerA']->id,
        ]);
        StockIssueLineModel::create([
            'id' => (string) Str::uuid(),
            'stock_issue_id' => $issue->id,
            'material_id' => $matId,
            'quantity' => 1,
            'unit_price' => 250000,
            'batch_code' => 'LOT-ABA-2026',
            'line_amount' => 250000,
        ]);

        // Officer A sees the issued material with 1000 ml usage quota + batch + slip code
        $issuedRes = $this->actingAs($ctx['officerA'], 'sanctum')
            ->getJson("/api/v1/farming-logs/member-issued-materials?crop_season_id={$ctx['seasonA']->id}&plot_id={$ctx['plotWithPolygon']->id}")
            ->assertStatus(200);

        $rows = $issuedRes->json('data');
        $this->assertNotEmpty($rows);
        $first = collect($rows)->firstWhere('issue_code', 'PXK-TEST-ABA-01');
        $this->assertNotNull($first);
        $this->assertSame('LOT-ABA-2026', $first['batch_number']);
        $this->assertSame('ml', $first['usage_unit']);
        $this->assertEquals(1000.0, (float) $first['remaining_usage_quantity']);

        // Tenant Isolation: Officer B MUST NOT see Coop A's issued stock
        $issuedBRes = $this->actingAs($ctx['officerB'], 'sanctum')
            ->getJson("/api/v1/farming-logs/member-issued-materials?crop_season_id={$ctx['seasonA']->id}&plot_id={$ctx['plotWithPolygon']->id}")
            ->assertStatus(200);
        $this->assertEmpty($issuedBRes->json('data'));
    }
}
