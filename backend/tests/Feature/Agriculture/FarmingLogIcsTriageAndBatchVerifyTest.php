<?php

namespace Tests\Feature\Agriculture;

use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogItemModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class FarmingLogIcsTriageAndBatchVerifyTest extends TestCase
{
    private function setupTenantFixture(): array
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-ICS-A',
            'legal_name' => 'HTX ICS A',
            'status' => 'ACTIVE',
        ]);
        $unitA = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'unit_code' => 'TO-ICS-A',
            'name' => 'Tổ Sản Xuất A',
            'crop' => 'Ớt chuông',
            'area' => 10.0,
            'status' => 'ACTIVE',
        ]);
        $plotA = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'plot_code' => 'NM-ICS-A1',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        $seasonA = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'name' => 'Vụ ICS Test',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subMonth()->toDateString(),
            'expected_end_date' => now()->addMonths(3)->toDateString(),
            'status' => 'ACTIVE',
        ]);

        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-ICS-B',
            'legal_name' => 'HTX ICS B',
            'status' => 'ACTIVE',
        ]);
        $unitB = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'unit_code' => 'TO-ICS-B',
            'name' => 'Tổ Sản Xuất B',
            'crop' => 'Ớt chuông',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);
        $plotB = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitB->id,
            'plot_code' => 'NM-ICS-B1',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        $seasonB = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitB->id,
            'name' => 'Vụ B',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subMonth()->toDateString(),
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
            'username' => 'farmer_ics_'.Str::random(5),
            'email' => Str::random(5).'@ics.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Xã viên A',
            'cooperative_id' => $coopA->id,
            'status' => 'ACTIVE',
        ]);
        $farmerA->roles()->attach($farmerRole->id);

        $officerA = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'officer_ics_'.Str::random(5),
            'email' => Str::random(5).'@ics.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Kỹ sư ICS A',
            'cooperative_id' => $coopA->id,
            'status' => 'ACTIVE',
        ]);
        $officerA->roles()->attach($officerRole->id);

        return compact('coopA', 'unitA', 'plotA', 'seasonA', 'coopB', 'plotB', 'seasonB', 'farmerA', 'officerA');
    }

    public function test_ics_precheck_lanes_critical_conflict_ack_and_duplicate_photo_detection(): void
    {
        $ctx = $this->setupTenantFixture();
        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');
        $dataUrl = 'data:image/png;base64,'.base64_encode($pngBytes);

        // 1. Clean WEEDING log -> GREEN
        $greenRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotA']->id,
                'activity_type' => 'WEEDING',
                'activity_date' => now()->toDateString(),
                'description' => 'Làm cỏ luống 1',
                'gps_lat' => 11.9404,
                'gps_lng' => 108.4583,
                'attachment_reference' => [$dataUrl],
            ]);
        $greenRes->assertStatus(201);
        $greenRes->assertJsonPath('data.ics_risk_tier', 'GREEN');
        $greenRes->assertJsonPath('data.status', 'SUBMITTED');

        // 2. Clean SPRAYING log -> YELLOW (due to force_spraying_yellow_lane default)
        $png2 = $pngBytes.'extra';
        $dataUrl2 = 'data:image/png;base64,'.base64_encode($png2);
        // Generate valid second PNG (just change 1 byte or use another valid 1x1 PNG)
        $png2Bytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
        $dataUrl2 = 'data:image/png;base64,'.base64_encode($png2Bytes);

        $yellowRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotA']->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => now()->toDateString(),
                'description' => 'Phun thuốc phòng trừ bọ trĩ',
                'gps_lat' => 11.9404,
                'gps_lng' => 108.4583,
                'attachment_reference' => [$dataUrl2],
                'items' => [
                    ['material_name' => 'Radiant 60SC', 'active_ingredient' => 'Spinetoram', 'quantity_applied' => 150, 'unit' => 'ml', 'phi_days' => 3],
                ],
            ]);
        $yellowRes->assertStatus(201);
        $yellowRes->assertJsonPath('data.ics_risk_tier', 'YELLOW');

        // 3. Reusing identical photo from greenRes on a new log -> RED duplicate hash
        $dupRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotA']->id,
                'activity_type' => 'PRUNING',
                'activity_date' => now()->toDateString(),
                'description' => 'Tỉa nhánh lặp ảnh',
                'gps_lat' => 11.9404,
                'gps_lng' => 108.4583,
                'attachment_reference' => [$dataUrl],
            ]);
        $dupRes->assertStatus(201);
        $dupRes->assertJsonPath('data.ics_risk_tier', 'RED');

        // 4. CRITICAL_CONFLICT blocked without conflict_acknowledged, allowed with requires_kcs_lab when acknowledged
        $conflictPayload = [
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->toDateString(),
            'description' => 'Trộn lỡ bình',
            'gps_lat' => 11.9404,
            'gps_lng' => 108.4583,
            'attachment_reference' => [$dataUrl2],
            'items' => [
                ['material_name' => 'Nấm Trichoderma', 'active_ingredient' => 'Trichoderma', 'quantity_applied' => 200, 'unit' => 'g', 'phi_days' => 0],
                ['material_name' => 'Ridomil Gold 68WG', 'active_ingredient' => 'Metalaxyl', 'quantity_applied' => 200, 'unit' => 'g', 'phi_days' => 1],
            ],
        ];
        $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', $conflictPayload)
            ->assertStatus(422);

        $conflictPayload['conflict_acknowledged'] = true;
        $conflictPayload['conflict_acknowledgement_note'] = 'Xã viên lỡ trộn bình trước khi kiểm tra';
        $ackRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', $conflictPayload);
        $ackRes->assertStatus(201);
        $ackRes->assertJsonPath('data.compatibility_status', 'CRITICAL_CONFLICT');
        $ackRes->assertJsonPath('data.requires_kcs_lab', true);
        $ackRes->assertJsonPath('data.phi_days', 14); // Authoritative server Metalaxyl PHI=14 overrides client phi_days=1
        $ackRes->assertJsonPath('data.ics_risk_tier', 'RED');
    }

    public function test_guarded_batch_verify_guards_risk_lanes_spot_check_sod_and_tenant(): void
    {
        $ctx = $this->setupTenantFixture();

        $g1 = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'activity_type' => 'WEEDING',
            'activity_date' => now()->toDateString(),
            'performed_by' => $ctx['farmerA']->id,
            'status' => 'SUBMITTED',
            'ics_risk_tier' => 'GREEN',
        ]);
        $g2 = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'activity_type' => 'IRRIGATION',
            'activity_date' => now()->toDateString(),
            'performed_by' => $ctx['farmerA']->id,
            'status' => 'SUBMITTED',
            'ics_risk_tier' => 'GREEN',
        ]);
        $y1 = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->toDateString(),
            'performed_by' => $ctx['farmerA']->id,
            'status' => 'SUBMITTED',
            'ics_risk_tier' => 'YELLOW',
        ]);
        $selfLog = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'activity_type' => 'PRUNING',
            'activity_date' => now()->toDateString(),
            'performed_by' => $ctx['officerA']->id,
            'status' => 'SUBMITTED',
            'ics_risk_tier' => 'GREEN',
        ]);
        $otherCoopLog = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonB']->id,
            'plot_id' => $ctx['plotB']->id,
            'activity_type' => 'WEEDING',
            'activity_date' => now()->toDateString(),
            'status' => 'SUBMITTED',
            'ics_risk_tier' => 'GREEN',
        ]);

        // 1. HTX_MEMBER denied (403)
        $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/batch-verify', [
                'log_ids' => [$g1->id],
                'spot_checked_ids' => [$g1->id],
            ])
            ->assertStatus(403);

        // 2. Partial spot-check (< 100%) denied (422 ERR_SPOT_CHECK_INSUFFICIENT — mọi phiếu kể cả Luồng Xanh phải kiểm 100%)
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/batch-verify', [
                'log_ids' => [$g1->id, $g2->id],
                'spot_checked_ids' => [$g1->id],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_SPOT_CHECK_INSUFFICIENT');

        // 3. Mixed batch with YELLOW log denied (422) & transaction rolled back (g1 stays SUBMITTED)
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/batch-verify', [
                'log_ids' => [$g1->id, $y1->id],
                'spot_checked_ids' => [$g1->id, $y1->id],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_BATCH_VERIFY_RISK_VIOLATION');
        $this->assertDatabaseHas('farming_logs', ['id' => $g1->id, 'status' => 'SUBMITTED']);

        // 4. Self-approval blocked (403 ERR_SELF_APPROVAL_FORBIDDEN)
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/batch-verify', [
                'log_ids' => [$selfLog->id],
                'spot_checked_ids' => [$selfLog->id],
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ERR_SELF_APPROVAL_FORBIDDEN');

        // 5. Cross-tenant log blocked (403 UNAUTHORIZED_TENANT_ACCESS)
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/batch-verify', [
                'log_ids' => [$otherCoopLog->id],
                'spot_checked_ids' => [$otherCoopLog->id],
            ])
            ->assertStatus(403);

        // 6. Clean GREEN batch succeeds ONLY when 100% logs are reviewed & writes batch_verify_id + audit event
        $ok = $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/batch-verify', [
                'log_ids' => [$g1->id, $g2->id],
                'spot_checked_ids' => [$g1->id, $g2->id],
                'notes' => 'Đã kiểm tra trực tiếp 100% từng phiếu Luồng Xanh đạt chuẩn',
            ]);
        $ok->assertStatus(200);
        $ok->assertJsonPath('data.verified_count', 2);
        $batchId = $ok->json('data.batch_verify_id');
        $this->assertNotEmpty($batchId);

        $this->assertDatabaseHas('farming_logs', [
            'id' => $g1->id,
            'status' => 'VERIFIED',
            'batch_verify_id' => $batchId,
        ]);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'FARMING_LOG_BATCH_VERIFIED',
            'entity_id' => $batchId,
            'cooperative_id' => $ctx['coopA']->id,
        ]);
    }

    public function test_biocontrol_check_compatibility_allows_empty_items_and_enforces_tenant_and_spraying_validation(): void
    {
        $ctx = $this->setupTenantFixture();

        // Create a recent chemical insecticide spraying log (5 days ago) on plotA
        $recentSpray = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->subDays(5)->toDateString(),
            'active_ingredient' => 'Abamectin',
            'status' => 'VERIFIED',
        ]);
        FarmingLogItemModel::create([
            'id' => (string) Str::uuid(),
            'farming_log_id' => $recentSpray->id,
            'material_name' => 'Abamectin 1.8EC',
            'active_ingredient' => 'Abamectin',
            'compatibility_tags_snapshot' => ['CHEM_INSECTICIDE'],
            'quantity_applied' => 100,
            'unit' => 'ml',
            'phi_days' => 7,
        ]);

        // 1. BIOCONTROL with empty items succeeds (200) and warns about recent chemical spray within 21d
        $bioRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/check-compatibility', [
                'plot_id' => $ctx['plotA']->id,
                'activity_date' => now()->toDateString(),
                'activity_type' => 'BIOCONTROL',
                'items' => [],
            ]);
        $bioRes->assertStatus(200);
        $bioRes->assertJsonPath('data.overall_severity', 'CAUTION');
        $this->assertNotEmpty($bioRes->json('data.warnings'));

        // 2. SPRAYING with empty items is still rejected (422)
        $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/check-compatibility', [
                'plot_id' => $ctx['plotA']->id,
                'activity_date' => now()->toDateString(),
                'activity_type' => 'SPRAYING',
                'items' => [],
            ])
            ->assertStatus(422);

        // 3. Cross-tenant plot on BIOCONTROL is blocked (403)
        $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs/check-compatibility', [
                'plot_id' => $ctx['plotB']->id,
                'activity_date' => now()->toDateString(),
                'activity_type' => 'BIOCONTROL',
                'items' => [],
            ])
            ->assertStatus(403);
    }

    public function test_rejected_logs_and_notifications_are_scoped_strictly_to_responsible_farmer_except_officers(): void
    {
        $ctx = $this->setupTenantFixture();
        $farmerRole = RoleModel::where('code', 'HTX_MEMBER')->firstOrFail();

        // Create a second farmer inside the SAME cooperative (coopA)
        $farmerA2 = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'farmer_ics_other_'.Str::random(5),
            'email' => Str::random(5).'@ics.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Xã viên A2 (Khác thửa)',
            'cooperative_id' => $ctx['coopA']->id,
            'status' => 'ACTIVE',
        ]);
        $farmerA2->roles()->attach($farmerRole->id);

        // Farmer A1 submits a log; Officer A rejects it
        $logByA1 = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'activity_type' => 'FERTILIZATION',
            'activity_date' => now()->toDateString(),
            'description' => 'Bón phân đợt 1 bởi Xã viên A1',
            'performed_by' => $ctx['farmerA']->id,
            'status' => 'SUBMITTED',
        ]);

        $rejectRes = $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logByA1->id}/reject", [
                'rejection_reason' => 'Ảnh chụp bao phân bị mờ, vui lòng chụp lại rõ nét.',
            ]);
        $rejectRes->assertStatus(200);

        // 1. Notification goes ONLY to farmerA (owner), NOT to farmerA2
        $this->assertEquals(1, $ctx['farmerA']->notifications()->get()->where('data.type', 'FIELD_LOG_REJECTED')->count());
        $this->assertEquals(0, $farmerA2->notifications()->get()->where('data.type', 'FIELD_LOG_REJECTED')->count());

        // 2. GET /api/v1/farming-logs?status=REJECTED returns the rejected log for farmerA, EMPTY for farmerA2
        $listA1 = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->getJson('/api/v1/farming-logs?status=REJECTED')
            ->assertStatus(200);
        $this->assertCount(1, $listA1->json('data'));
        $this->assertSame($logByA1->id, $listA1->json('data.0.id'));

        $listA2 = $this->actingAs($farmerA2, 'sanctum')
            ->getJson('/api/v1/farming-logs?status=REJECTED')
            ->assertStatus(200);
        $this->assertCount(0, $listA2->json('data'));

        // 3. Direct read (GET /{id}) & mutation (POST /{id}/correct) by farmerA2 are both blocked (403)
        $this->actingAs($farmerA2, 'sanctum')
            ->getJson("/api/v1/farming-logs/{$logByA1->id}")
            ->assertStatus(403);

        $this->actingAs($farmerA2, 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logByA1->id}/correct", [
                'description' => 'Cố tình sửa phiếu người khác',
                'correction_reason' => 'Thử truy cập trái phép',
            ])
            ->assertStatus(403);

        // 4. Authorized exception: Officer A still sees all rejected logs in the cooperative
        $listOfficer = $this->actingAs($ctx['officerA'], 'sanctum')
            ->getJson('/api/v1/farming-logs?status=REJECTED')
            ->assertStatus(200);
        $this->assertCount(1, $listOfficer->json('data'));
    }
}
