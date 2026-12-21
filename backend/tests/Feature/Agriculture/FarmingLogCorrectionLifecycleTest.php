<?php

namespace Tests\Feature\Agriculture;

use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class FarmingLogCorrectionLifecycleTest extends TestCase
{
    private function seedActors(): array
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-COR-A',
            'legal_name' => 'HTX Sửa Sai A',
            'status' => 'ACTIVE',
        ]);
        $unitA = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'unit_code' => 'TO-COR-A',
            'name' => 'Tổ Sản Xuất A',
            'crop' => 'Ớt chuông',
            'area' => 10.0,
            'status' => 'ACTIVE',
        ]);
        $plotA = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'plot_code' => 'NM-COR-A1',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        $seasonA = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'name' => 'Vụ Đính Chính A',
            'crop' => 'Ớt chuông',
            'start_date' => '2026-09-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'ACTIVE',
        ]);

        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-COR-B',
            'legal_name' => 'HTX Khác B',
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
            'username' => 'farmer_cor_'.Str::random(4),
            'email' => Str::random(5).'@cor.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Nông Dân Sửa Sai',
            'cooperative_id' => $coopA->id,
            'status' => 'ACTIVE',
        ]);
        $farmerA->roles()->attach($farmerRole->id);

        $strangerFarmerA = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'other_farmer_'.Str::random(4),
            'email' => Str::random(5).'@cor.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Nông Dân Khác',
            'cooperative_id' => $coopA->id,
            'status' => 'ACTIVE',
        ]);
        $strangerFarmerA->roles()->attach($farmerRole->id);

        $officerA = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'officer_cor_'.Str::random(4),
            'email' => Str::random(5).'@cor.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Kỹ Sư ICS A',
            'cooperative_id' => $coopA->id,
            'status' => 'ACTIVE',
        ]);
        $officerA->roles()->attach($officerRole->id);

        $officerB = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'officer_cor_b_'.Str::random(4),
            'email' => Str::random(5).'@cor.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Kỹ Sư HTX B',
            'cooperative_id' => $coopB->id,
            'status' => 'ACTIVE',
        ]);
        $officerB->roles()->attach($officerRole->id);

        return compact('coopA', 'unitA', 'plotA', 'seasonA', 'coopB', 'farmerA', 'strangerFarmerA', 'officerA', 'officerB');
    }

    public function test_pre_harvest_revision_resubmit_and_soft_void(): void
    {
        $ctx = $this->seedActors();

        // 1. Farmer creates SPRAYING log with Abamectin (PHI=7)
        $createRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson('/api/v1/farming-logs', [
                'crop_season_id' => $ctx['seasonA']->id,
                'plot_id' => $ctx['plotA']->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => now()->toDateString(),
                'description' => 'Ghi nhầm thuốc trừ sâu',
                'gps_lat' => 11.9404,
                'gps_lng' => 108.4583,
                'items' => [
                    ['material_name' => 'Abamectin 3.6EC', 'active_ingredient' => 'Abamectin', 'quantity_applied' => 100, 'unit' => 'ml', 'phi_days' => 7],
                ],
            ]);
        $createRes->assertStatus(201);
        $logId = $createRes->json('data.id');
        $oldHash = $createRes->json('data.hash_sha256');

        // Officer rejects it
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logId}/reject", [
                'rejection_reason' => 'Chai thuốc chụp kèm là thuốc nấm Mancozeb, không phải Abamectin.',
            ])
            ->assertStatus(200);

        // Stranger member cannot correct someone else's log (403)
        $this->actingAs($ctx['strangerFarmerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logId}/correct", [
                'correction_reason' => 'Cố sửa hộ người khác',
                'description' => 'Hack',
            ])
            ->assertStatus(403);

        // Banned pesticide blocked on correction too (422)
        $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logId}/correct", [
                'correction_reason' => 'Thử chèn thuốc cấm',
                'items' => [
                    ['material_name' => 'Chlorpyrifos', 'active_ingredient' => 'Chlorpyrifos', 'quantity_applied' => 50, 'unit' => 'ml', 'phi_days' => 14],
                ],
            ])
            ->assertStatus(422);

        // Author corrects to Mancozeb (PHI=14) & resubmits
        $correctRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logId}/correct", [
                'correction_reason' => 'Nhìn nhầm vỏ chai, thực tế đã phun Dithane Mancozeb 80WP',
                'description' => 'Phun Dithane Mancozeb trừ thán thư',
                'items' => [
                    ['material_name' => 'Dithane 80WP', 'active_ingredient' => 'Mancozeb', 'quantity_applied' => 800, 'unit' => 'g', 'phi_days' => 14],
                ],
            ]);
        $correctRes->assertStatus(200);
        $correctRes->assertJsonPath('data.status', 'SUBMITTED');
        $correctRes->assertJsonPath('data.revision_count', 1);
        $correctRes->assertJsonPath('data.phi_days', 14);
        $correctRes->assertJsonPath('data.prev_hash', $oldHash);

        $this->assertDatabaseHas('farming_log_revisions', [
            'farming_log_id' => $logId,
            'version_no' => 1,
            'corrected_by' => $ctx['farmerA']->id,
        ]);

        // Now soft VOID the log cleanly -> status becomes VOIDED, row kept in DB, plot quarantine released
        $voidRes = $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$logId}/void", [
                'void_reason' => 'Ghi trùng 2 lần cùng buổi chiều trên điện thoại.',
            ]);
        $voidRes->assertStatus(200);
        $voidRes->assertJsonPath('data.status', 'VOIDED');
        $this->assertDatabaseHas('farming_logs', ['id' => $logId, 'status' => 'VOIDED']);
        $this->assertDatabaseHas('farm_plots', ['id' => $ctx['plotA']->id, 'status' => 'ACTIVE']);
    }

    public function test_post_harvest_amendment_triggers_phi_recall_and_blocks_direct_mutation(): void
    {
        $ctx = $this->seedActors();

        $log = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-10-01',
            'active_ingredient' => 'Spinetoram',
            'phi_days' => 3,
            'description' => 'Phun đúng quy trình 01/10',
            'performed_by' => $ctx['farmerA']->id,
            'verified_by' => $ctx['officerA']->id,
            'verified_at' => now(),
            'status' => 'VERIFIED',
            'ics_risk_tier' => 'YELLOW',
            'hash_sha256' => hash('sha256', 'seed-verified-log'),
        ]);

        // Harvest occurred on 2026-10-10 (safe for 3-day PHI -> 2026-10-04) & packed into Lot
        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $ctx['seasonA']->id,
            'plot_id' => $ctx['plotA']->id,
            'harvest_date' => '2026-10-10',
            'quantity' => 500,
            'unit' => 'Kg',
            'grade' => 'GRADE_A',
        ]);
        $lot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT-OT-RECALL-01',
            'harvest_id' => $harvest->id,
            'quantity' => 500,
            'unit' => 'Kg',
            'status' => 'AVAILABLE',
        ]);

        // Cannot void, unverify, or direct-edit a verified/harvested log
        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$log->id}/unverify", [
                'reason' => 'Không được hoàn duyệt nhật ký sau thu hoạch',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_POST_HARVEST_REQUIRES_AMENDMENT');
        $this->assertEquals('VERIFIED', FarmingLogModel::find($log->id)->status);

        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$log->id}/void", [
                'void_reason' => 'Không được xóa nhật ký sau thu hoạch',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_POST_HARVEST_REQUIRES_AMENDMENT');

        $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$log->id}/correct", [
                'correction_reason' => 'Không được sửa nhật ký VERIFIED',
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_REQUIRES_AMENDMENT_FLOW');

        // Member cannot create amendment (403)
        $this->actingAs($ctx['farmerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$log->id}/amendments", [
                'amendment_type' => 'PHI_CORRECTION',
                'reason' => 'Thành viên không được lập đính chính',
                'corrected_fields' => ['phi_days' => 14],
            ])
            ->assertStatus(403);

        // Cross-tenant officer cannot create amendment (403)
        $this->actingAs($ctx['officerB'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$log->id}/amendments", [
                'amendment_type' => 'PHI_CORRECTION',
                'reason' => 'Truy cập trái phép HTX khác',
                'corrected_fields' => ['phi_days' => 14],
            ])
            ->assertStatus(403);

        // Officer creates PHI_CORRECTION Amendment revealing farmer actually used Mancozeb (PHI=14 -> 2026-10-15 > harvest 2026-10-10)
        $amendRes = $this->actingAs($ctx['officerA'], 'sanctum')
            ->postJson("/api/v1/farming-logs/{$log->id}/amendments", [
                'amendment_type' => 'MATERIAL_CORRECTION',
                'reason' => 'Kiểm tra bao bì thực tế phát hiện phun Mancozeb (PHI 14 ngày) thay vì Spinetoram',
                'corrected_fields' => [
                    'active_ingredient' => 'Mancozeb',
                    'material_name' => 'Dithane 80WP',
                ],
            ]);
        $amendRes->assertStatus(201);
        $amendRes->assertJsonPath('data.phi_impact_detected', true);
        $this->assertContains($lot->id, $amendRes->json('data.triggered_recall_lot_ids'));

        // Original farming_log remains immutable (phi_days stays 3)
        $this->assertDatabaseHas('farming_logs', [
            'id' => $log->id,
            'phi_days' => 3,
            'active_ingredient' => 'Spinetoram',
        ]);

        // Audit alert created for Lot recall team
        $this->assertDatabaseHas('audit_events', [
            'action' => 'POST_HARVEST_PHI_AMENDMENT_ALERT',
            'cooperative_id' => $ctx['coopA']->id,
        ]);
    }
}
