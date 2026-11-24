<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class CascadeLotRecallTest extends TestCase
{
    private function createCooperative(?string $code = null): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $code ?: 'HTX_RECALL_'.Str::random(4),
            'legal_name' => 'HTX Nông Nghiệp Kiểm Soát Thu Hồi',
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithPermissions(CooperativeModel $coop, array $permissionCodes): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => 'HTX_OWNER'],
            ['id' => (string) Str::uuid(), 'name' => 'Chủ Tịch HTX']
        );

        foreach ($permissionCodes as $pCode) {
            $permission = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => 'Perm '.$pCode, 'module' => 'Agriculture']
            );
            $role->permissions()->attach($permission->id);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'recall_user_'.Str::random(5),
            'email' => 'recall_user_'.Str::random(5).'@example.com',
            'password' => Hash::make('password123'),
            'full_name' => 'Cán Bộ Kiểm Soát VietGAP',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_recall_parent_lot_automatically_cascades_to_all_child_lots(): void
    {
        $coop = $this->createCooperative('HTX_CASCADE_RECALL');
        $user = $this->createUserWithPermissions($coop, ['AGRICULTURE.CREATE', 'AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC_TEST_01',
            'name' => 'Vùng Canh Tác Nhà Kính 01',
            'crop' => 'Ớt Chuông Sweet Palermo',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'season_code' => 'VU_THU_DONG_2026',
            'name' => 'Vụ Thu Đông Ớt Chuông',
            'crop' => 'SWEET_PALERMO',
            'start_date' => '2026-08-01',
            'expected_end_date' => '2027-01-31',
            'status' => 'IN_PROGRESS',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT_NK_01',
            'area' => 1000.0,
            'status' => 'ACTIVE',
        ]);

        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-09-01',
            'quantity' => 1000.0,
            'unit' => 'KG',
        ]);

        // 1. Create Parent Lot
        $parentLot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT_PARENT_TEST_01',
            'harvest_id' => $harvest->id,
            'quantity' => 1000.0,
            'remaining_quantity' => 0.0,
            'unit' => 'KG',
            'status' => 'AVAILABLE',
        ]);

        // 2. Create 2 Child Lots originating from Parent Lot
        $childLot1 = LotModel::create([
            'id' => (string) Str::uuid(),
            'parent_lot_id' => $parentLot->id,
            'lot_code' => 'LOT_CHILD_TEST_01_P1',
            'harvest_id' => $harvest->id,
            'quantity' => 500.0,
            'remaining_quantity' => 500.0,
            'unit' => 'KG',
            'status' => 'PACKED',
            'transformation_type' => 'SPLIT',
        ]);

        $childLot2 = LotModel::create([
            'id' => (string) Str::uuid(),
            'parent_lot_id' => $parentLot->id,
            'lot_code' => 'LOT_CHILD_TEST_01_P2',
            'harvest_id' => $harvest->id,
            'quantity' => 500.0,
            'remaining_quantity' => 500.0,
            'unit' => 'KG',
            'status' => 'AVAILABLE',
            'transformation_type' => 'SPLIT',
        ]);

        // 3. Trigger Emergency Recall on Parent Lot via API
        $response = $this->actingAs($user, 'sanctum')->postJson("/api/v1/lots/{$parentLot->id}/recall", [
            'reason' => 'Phát hiện dư lượng hoạt chất cấm theo TCVN 11892-1:2017 Mục 4.10',
        ]);

        $response->assertStatus(200);
        $response->assertJsonPath('data.status', 'RECALLED');

        // 4. Assert Parent Lot updated in DB
        $freshParent = LotModel::find($parentLot->id);
        $this->assertEquals('RECALLED', $freshParent->status);
        $this->assertEquals('Phát hiện dư lượng hoạt chất cấm theo TCVN 11892-1:2017 Mục 4.10', $freshParent->recall_reason);
        $this->assertNotNull($freshParent->recalled_at);

        // 5. Assert BOTH child lots were automatically cascaded to RECALLED
        $freshChild1 = LotModel::find($childLot1->id);
        $this->assertEquals('RECALLED', $freshChild1->status);
        $this->assertStringContainsString('LOT_PARENT_TEST_01', $freshChild1->recall_reason);
        $this->assertNotNull($freshChild1->recalled_at);

        $freshChild2 = LotModel::find($childLot2->id);
        $this->assertEquals('RECALLED', $freshChild2->status);
        $this->assertStringContainsString('LOT_PARENT_TEST_01', $freshChild2->recall_reason);
        $this->assertNotNull($freshChild2->recalled_at);

        // 6. Assert Audit Logs record both LOT_RECALLED and LOT_CASCADE_RECALLED
        $this->assertDatabaseHas('audit_events', [
            'action' => 'LOT_RECALLED',
            'entity_id' => $parentLot->id,
        ]);

        $this->assertDatabaseHas('audit_events', [
            'action' => 'LOT_CASCADE_RECALLED',
            'entity_id' => $childLot1->id,
        ]);

        $this->assertDatabaseHas('audit_events', [
            'action' => 'LOT_CASCADE_RECALLED',
            'entity_id' => $childLot2->id,
        ]);
    }
}
