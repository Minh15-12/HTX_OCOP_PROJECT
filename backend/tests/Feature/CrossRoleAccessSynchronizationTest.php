<?php

namespace Tests\Feature;

use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

class CrossRoleAccessSynchronizationTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->artisan('db:seed', ['--class' => 'SystemReferenceSeeder']);
        $this->artisan('db:seed', ['--class' => 'UserSeeder']);
        $this->artisan('db:seed', ['--class' => 'MemberSeeder']);
    }

    public function test_accountant_can_read_seasons_and_harvests_for_settlement_while_keeping_sod(): void
    {
        $accountant = UserModel::where('username', 'ketoan01')->firstOrFail();
        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $accountant->cooperative_id,
            'unit_code' => 'VU-ACC-01',
            'name' => 'Vùng trồng test Kế toán',
            'crop' => 'Ớt chuông Sweet Palermo',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);

        $this->actingAs($accountant, 'sanctum')->getJson('/api/v1/crop-seasons')->assertStatus(200);
        $this->actingAs($accountant, 'sanctum')->getJson('/api/v1/harvests')->assertStatus(200);
        // Must still NOT mutate agriculture
        $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/crop-seasons', [
            'production_unit_id' => $unit->id,
            'name' => 'Mùa vụ trái phép',
            'crop' => 'Ớt chuông Sweet Palermo',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-06-30',
        ])->assertStatus(403);
    }

    public function test_storekeeper_can_read_members_and_seasons_for_stock_issues_and_reconciliation(): void
    {
        $storekeeper = UserModel::where('username', 'thukho01')->firstOrFail();

        $this->actingAs($storekeeper, 'sanctum')->getJson('/api/v1/members')->assertStatus(200);
        $this->actingAs($storekeeper, 'sanctum')->getJson('/api/v1/crop-seasons')->assertStatus(200);
        // Must stay blocked from financial ledger & dashboard report
        $this->actingAs($storekeeper, 'sanctum')->getJson('/api/v1/cash-transactions')->assertStatus(403);
        $this->actingAs($storekeeper, 'sanctum')->getJson('/api/v1/reports/dashboard')->assertStatus(403);
    }

    public function test_ocop_preparer_and_agriculture_officer_and_htx_staff_cross_feature_reads(): void
    {
        $preparer = UserModel::where('username', 'chuyenvien_ocop01')->firstOrFail();
        $agriOfficer = UserModel::where('username', 'canbo_nongnghiep01')->firstOrFail();
        $staff = UserModel::where('username', 'nvhtx01')->firstOrFail();

        // OCOP_PREPARER reads members for CoopProfile & live evidence preview
        $this->actingAs($preparer, 'sanctum')->getJson('/api/v1/members')->assertStatus(200);
        // AGRICULTURE_OFFICER & HTX_STAFF read OCOP criteria (visible on Sidebar)
        $this->actingAs($agriOfficer, 'sanctum')->getJson('/api/v1/ocop/criteria-versions')->assertStatus(200);
        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/ocop/criteria-versions')->assertStatus(200);
        // AGRICULTURE_OFFICER can export farming logs
        $this->actingAs($agriOfficer, 'sanctum')->get('/api/v1/reports/export/farming-logs')->assertStatus(200);
    }

    public function test_htx_staff_can_create_and_submit_draft_stock_receipt_but_cannot_approve(): void
    {
        $staff = UserModel::where('username', 'nvhtx01')->firstOrFail();
        $coop = CooperativeModel::findOrFail($staff->cooperative_id);

        $warehouse = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'warehouse_code' => 'WH-STAFF-01',
            'name' => 'Kho Vật tư chính',
            'status' => 'ACTIVE',
        ]);
        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'VT-STAFF-01',
            'name' => 'Phân hữu cơ vi sinh',
            'category' => 'FERTILIZER',
            'unit' => 'kg',
            'status' => 'ACTIVE',
        ]);

        $createResp = $this->actingAs($staff, 'sanctum')->postJson('/api/v1/stock-receipts', [
            'warehouse_id' => $warehouse->id,
            'receipt_date' => '2026-10-15',
            'supplier_information' => ['name' => 'Đại lý Vật tư Lâm Đồng'],
            'lines' => [[
                'material_id' => $material->id,
                'quantity' => 25,
                'unit_price' => 15000,
                'batch_code' => 'LOT-STAFF-001',
            ]],
        ]);
        $createResp->assertStatus(201);
        $receiptId = $createResp->json('data.id');

        // HTX_STAFF can submit draft for approval
        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/stock-receipts/{$receiptId}/submit")
            ->assertStatus(200);

        // HTX_STAFF CANNOT approve (requires STOCK.APPROVE)
        $this->actingAs($staff, 'sanctum')
            ->postJson("/api/v1/stock-receipts/{$receiptId}/approve")
            ->assertStatus(403);
    }

    public function test_htx_owner_cannot_manage_global_ocop_criteria_and_htx_director_lacks_legal_submit_permission(): void
    {
        $owner = UserModel::where('username', 'admin_htx')->firstOrFail();
        $director = UserModel::where('username', 'giamdoc01')->firstOrFail();

        $this->assertFalse($owner->hasPermission('OCOP_CRITERIA.MANAGE'));
        $this->assertFalse($owner->hasPermission('ROLE.MANAGE'));
        $this->assertFalse($director->hasPermission('OCOP_APPLICATION.SUBMIT'));

        $this->actingAs($owner, 'sanctum')->postJson('/api/v1/ocop/criteria-versions', [
            'version_code' => 'OCOP-OWNER-TEST-2026',
            'name' => 'Bộ tiêu chí thử nghiệm Chủ tịch HTX',
        ])->assertStatus(403);
    }

    public function test_htx_member_linked_to_member_profile_and_strictly_scoped_to_own_plots(): void
    {
        $xavien = UserModel::where('username', 'xavien01')->firstOrFail();
        $tv001 = MemberModel::where('member_code', 'TV001')->firstOrFail();
        $tv002 = MemberModel::where('member_code', 'TV002')->firstOrFail();

        $this->assertSame($xavien->id, $tv001->user_id);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $tv001->cooperative_id,
            'unit_code' => 'VU-SCOPE-01',
            'name' => 'Vùng trồng thử nghiệm',
            'crop' => 'Ớt chuông Sweet Palermo',
            'area' => 3.5,
            'status' => 'ACTIVE',
        ]);
        $ownPlot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PL-OWN-01',
            'area' => 1.2,
            'status' => 'ACTIVE',
        ]);
        $otherPlot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PL-OTHER-02',
            'area' => 1.5,
            'status' => 'ACTIVE',
        ]);
        MemberPlotAssignmentModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $tv001->id,
            'plot_id' => $ownPlot->id,
            'start_date' => '2026-01-01',
            'status' => 'ACTIVE',
        ]);
        MemberPlotAssignmentModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $tv002->id,
            'plot_id' => $otherPlot->id,
            'start_date' => '2026-01-01',
            'status' => 'ACTIVE',
        ]);

        // Even if client tampers ?member_id=$tv002->id, backend strictly returns ONLY TV001's own plot
        $resp = $this->actingAs($xavien, 'sanctum')
            ->getJson("/api/v1/farm-plots?member_id={$tv002->id}")
            ->assertStatus(200);

        $codes = collect($resp->json('data'))->pluck('plot_code')->all();
        $this->assertSame(['PL-OWN-01'], $codes);

        // /auth/me includes member_id & member_code for frontend scoping
        $this->actingAs($xavien, 'sanctum')
            ->getJson('/api/v1/auth/me')
            ->assertStatus(200)
            ->assertJsonPath('data.member_id', $tv001->id)
            ->assertJsonPath('data.member_code', 'TV001');
    }
}
