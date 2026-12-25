<?php

namespace Tests\Feature\Agriculture;

use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\TankMixRecipeModel;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class TankMixRecipeTest extends TestCase
{
    private function bootstrapActor(string $roleCode, array $permissions, CooperativeModel $coop): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        foreach ($permissions as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Agriculture']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => strtolower($roleCode).'_'.Str::random(5),
            'email' => Str::random(6).'@recipe.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Cán bộ '.$roleCode,
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_recipe_lifecycle_safety_guard_audit_rbac_and_tenant_isolation(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-RCP-A',
            'legal_name' => 'HTX Công Thức A',
            'status' => 'ACTIVE',
        ]);
        $coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-RCP-B',
            'legal_name' => 'HTX Công Thức B',
            'status' => 'ACTIVE',
        ]);

        $officerA = $this->bootstrapActor('AGRICULTURE_OFFICER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE'], $coopA);
        $supervisorA = $this->bootstrapActor('HTX_SUPERVISOR', ['AGRICULTURE.READ'], $coopA);
        $memberA = $this->bootstrapActor('HTX_MEMBER', ['AGRICULTURE.READ'], $coopA);
        $officerB = $this->bootstrapActor('AGRICULTURE_OFFICER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE'], $coopB);

        // 1. Safe recipe succeeds, stores server-computed PHI + version + SHA-256 audit log
        $createRes = $this->actingAs($officerA, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/recipes', [
                'name' => 'Bài pha trị Bọ trĩ sinh học chuẩn HTX',
                'target_pest' => 'Bọ trĩ (Thrips)',
                'crop_name' => 'Ớt chuông Sweet Palermo',
                'tank_capacity_liters' => 20,
                'notes' => 'Phun chiều mát sau 16h',
                'items' => [
                    ['source' => 'CATALOG', 'material_name' => 'Matrine', 'active_ingredient' => 'Matrine', 'quantity_applied' => 25, 'unit' => 'ml', 'phi_days' => 0],
                    ['source' => 'CATALOG', 'material_name' => 'Chitosan (Oligochitosan)', 'active_ingredient' => 'Chitosan (Oligochitosan)', 'quantity_applied' => 30, 'unit' => 'ml', 'phi_days' => 0],
                ],
            ]);

        $createRes->assertStatus(201);
        $createRes->assertJsonPath('data.recipe_code', 'CT-PHA-01');
        $createRes->assertJsonPath('data.overall_severity', 'SAFE');
        $createRes->assertJsonPath('data.max_phi_days', 3); // Server-authoritative PHI (client sent 0)
        $createRes->assertJsonPath('data.live_compliance_status', 'VALID');
        $recipeId = $createRes->json('data.id');

        $this->assertTrue(
            AuditEventModel::withoutGlobalScopes()
                ->where('cooperative_id', $coopA->id)
                ->where('action', 'TANK_MIX_RECIPE_CREATED')
                ->where('entity_id', $recipeId)
                ->exists()
        );

        // 2. Prohibited & Critical Conflict recipes are strictly rejected (422)
        $bannedRes = $this->actingAs($officerA, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/recipes', [
                'name' => 'Bài pha chứa thuốc cấm',
                'items' => [
                    ['source' => 'CATALOG', 'material_name' => 'Chlorpyrifos', 'active_ingredient' => 'Chlorpyrifos', 'quantity_applied' => 20, 'unit' => 'ml'],
                ],
            ]);
        $bannedRes->assertStatus(422);
        $bannedRes->assertJsonPath('error.code', 'ERR_UNSAFE_RECIPE_NOT_ALLOWED');

        $conflictRes = $this->actingAs($officerA, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/recipes', [
                'name' => 'Bài pha kết tủa Canxi + Lân',
                'items' => [
                    ['source' => 'CATALOG', 'material_name' => 'Calcium Nitrate / Cal-Mag (Phân Canxi lá)', 'active_ingredient' => 'Calcium Nitrate / Cal-Mag (Phân Canxi lá)', 'quantity_applied' => 40, 'unit' => 'g'],
                    ['source' => 'CATALOG', 'material_name' => 'Phân bón lá giàu Lân / Kali Sulfate', 'active_ingredient' => 'Phân bón lá giàu Lân / Kali Sulfate', 'quantity_applied' => 40, 'unit' => 'g'],
                ],
            ]);
        $conflictRes->assertStatus(422);
        $conflictRes->assertJsonPath('error.code', 'ERR_UNSAFE_RECIPE_NOT_ALLOWED');

        // 3. RBAC SoD: HTX_SUPERVISOR can read, cannot create/archive; HTX_MEMBER blocked (Option A)
        $this->actingAs($supervisorA, 'sanctum')
            ->getJson('/api/v1/agrochemical-catalog/recipes')
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->actingAs($supervisorA, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/recipes/{$recipeId}/archive")
            ->assertStatus(403);

        $this->actingAs($memberA, 'sanctum')
            ->getJson('/api/v1/agrochemical-catalog/recipes')
            ->assertStatus(403);

        // 4. Tenant isolation: HTX B sees 0 recipes and cannot archive HTX A's recipe
        $this->actingAs($officerB, 'sanctum')
            ->getJson('/api/v1/agrochemical-catalog/recipes')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');

        $this->actingAs($officerB, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/recipes/{$recipeId}/archive")
            ->assertStatus(404);

        // 5. Archive & Restore work cleanly for owning officer
        $this->actingAs($officerA, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/recipes/{$recipeId}/archive")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ARCHIVED');

        $this->actingAs($officerA, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/recipes/{$recipeId}/restore")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ACTIVE');

        // 6. Live circular drift check: if Matrine becomes BANNED in active version, list reports BLOCKED_BY_CIRCULAR
        $activeVer = PesticideCatalogVersionModel::where('status', 'PUBLISHED')->firstOrFail();
        PesticideActiveIngredientModel::where('catalog_version_id', $activeVer->id)
            ->where('normalized_name', 'matrine')
            ->update(['regulatory_status' => 'BANNED']);

        $driftRes = $this->actingAs($officerA, 'sanctum')
            ->getJson('/api/v1/agrochemical-catalog/recipes');
        $driftRes->assertStatus(200);
        $driftRes->assertJsonPath('data.0.live_compliance_status', 'BLOCKED_BY_CIRCULAR');
        $driftRes->assertJsonPath('data.0.live_severity', 'PROHIBITED');

        // Confirm recipe stays in DB (soft-archived/history preserved, never hard deleted)
        $this->assertDatabaseHas('tank_mix_recipes', ['id' => $recipeId, 'cooperative_id' => $coopA->id]);
        $this->assertSame(1, TankMixRecipeModel::withoutTenantScope()->where('cooperative_id', $coopA->id)->count());
    }
}
