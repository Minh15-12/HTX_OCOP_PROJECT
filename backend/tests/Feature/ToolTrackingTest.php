<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MemberToolTrackingModel;
use Tests\TestCase;

class ToolTrackingTest extends TestCase
{
    private function seedTenant(string $suffix): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_TOOL_'.$suffix,
            'legal_name' => 'HTX Nông cụ '.$suffix,
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'ROLE_TOOL_'.$suffix.'_'.Str::random(4),
            'name' => 'Tool Role '.$suffix,
        ]);

        foreach (['INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.UPDATE'] as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Inventory']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'tool_user_'.$suffix.'_'.Str::random(4),
            'email' => 'tool_'.$suffix.'_'.Str::random(4).'@test.local',
            'password' => Hash::make('password123'),
            'full_name' => 'Thủ kho '.$suffix,
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'TV-TOOL-'.$suffix,
            'identity_information' => ['full_name' => 'Nguyễn Văn '.$suffix],
            'status' => 'ACTIVE',
            'member_type' => 'OFFICIAL',
            'joined_date' => now()->toDateString(),
        ]);

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PU-'.$suffix,
            'name' => 'Vùng trồng '.$suffix,
            'crop' => 'Ớt chuông',
            'area' => 2.5,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-'.$suffix,
            'area' => 0.5,
            'status' => 'ACTIVE',
        ]);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'TOOL-SKU-'.$suffix,
            'name' => 'Bình xịt điện '.$suffix,
            'category' => 'TOOL',
            'unit' => 'CAI',
            'is_durable_tool' => true,
        ]);

        return compact('coop', 'user', 'member', 'unit', 'plot', 'material');
    }

    public function test_update_tool_blocks_cross_tenant_farm_plot_idor(): void
    {
        $tenantA = $this->seedTenant('A');
        $tenantB = $this->seedTenant('B');

        $createResp = $this->actingAs($tenantA['user'], 'sanctum')
            ->postJson('/api/v1/tool-trackings', [
                'member_id' => $tenantA['member']->id,
                'material_id' => $tenantA['material']->id,
                'farm_plot_id' => $tenantA['plot']->id,
                'serial_number' => 'TOOL-A-001',
                'assigned_date' => now()->toDateString(),
            ])
            ->assertStatus(201);

        $trackingId = $createResp->json('data.id');

        $this->actingAs($tenantA['user'], 'sanctum')
            ->patchJson("/api/v1/tool-trackings/{$trackingId}", [
                'farm_plot_id' => $tenantB['plot']->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->assertDatabaseHas('member_tool_trackings', [
            'id' => $trackingId,
            'farm_plot_id' => $tenantA['plot']->id,
        ]);
    }

    public function test_update_tool_rejects_nonexistent_farm_plot(): void
    {
        $tenantA = $this->seedTenant('A2');

        $trackingId = $this->actingAs($tenantA['user'], 'sanctum')
            ->postJson('/api/v1/tool-trackings', [
                'member_id' => $tenantA['member']->id,
                'material_id' => $tenantA['material']->id,
                'farm_plot_id' => $tenantA['plot']->id,
                'serial_number' => 'TOOL-A2-001',
            ])
            ->assertStatus(201)
            ->json('data.id');

        $this->actingAs($tenantA['user'], 'sanctum')
            ->patchJson("/api/v1/tool-trackings/{$trackingId}", [
                'farm_plot_id' => (string) Str::uuid(),
            ])
            ->assertStatus(404)
            ->assertJsonPath('error.code', 'PLOT_NOT_FOUND');
    }

    public function test_tool_tracking_lifecycle_search_calibrate_and_replace(): void
    {
        $tenantA = $this->seedTenant('LIFE');
        $tenantB = $this->seedTenant('OTHER');

        // Reject cross-tenant member/plot on assign
        $this->actingAs($tenantA['user'], 'sanctum')
            ->postJson('/api/v1/tool-trackings', [
                'member_id' => $tenantB['member']->id,
                'material_id' => $tenantA['material']->id,
            ])
            ->assertStatus(403);

        $this->actingAs($tenantA['user'], 'sanctum')
            ->postJson('/api/v1/tool-trackings', [
                'member_id' => $tenantA['member']->id,
                'material_id' => $tenantA['material']->id,
                'farm_plot_id' => $tenantB['plot']->id,
            ])
            ->assertStatus(403);

        $trackingId = $this->actingAs($tenantA['user'], 'sanctum')
            ->postJson('/api/v1/tool-trackings', [
                'member_id' => $tenantA['member']->id,
                'material_id' => $tenantA['material']->id,
                'farm_plot_id' => $tenantA['plot']->id,
                'serial_number' => 'TOOL-LIFE-001',
                'next_calibration_date' => now()->addMonths(3)->toDateString(),
            ])
            ->assertStatus(201)
            ->json('data.id');

        // Search by member full_name inside JSON column
        $this->actingAs($tenantA['user'], 'sanctum')
            ->getJson('/api/v1/tool-trackings?search=LIFE')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        // Calibrate
        $this->actingAs($tenantA['user'], 'sanctum')
            ->patchJson("/api/v1/tool-trackings/{$trackingId}/status", [
                'action' => 'CALIBRATE',
                'note' => 'Kiểm định đạt chuẩn',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.calibration_status', 'CALIBRATED');

        // Replace 1:1
        $newId = $this->actingAs($tenantA['user'], 'sanctum')
            ->patchJson("/api/v1/tool-trackings/{$trackingId}/status", [
                'action' => 'REPLACE_1_1',
                'note' => 'Hỏng bơm',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'IN_USE')
            ->json('data.id');

        $this->assertNotEquals($trackingId, $newId);
        $this->assertEquals('DAMAGED_RETURNED', MemberToolTrackingModel::find($trackingId)->status);
        $this->assertDatabaseHas('audit_events', [
            'cooperative_id' => $tenantA['coop']->id,
            'action' => 'TOOL_REPLACED_1_1_TK005',
            'entity_id' => $newId,
        ]);
    }
}
