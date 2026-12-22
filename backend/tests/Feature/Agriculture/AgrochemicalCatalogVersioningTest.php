<?php

namespace Tests\Feature\Agriculture;

use Carbon\Carbon;
use Database\Seeders\AgrochemicalCatalogSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\AgrochemicalCatalogService;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Tests\TestCase;

class AgrochemicalCatalogVersioningTest extends TestCase
{
    private function seedRolesAndUsers(CooperativeModel $coop, string $roleCode, array $perms): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );
        foreach ($perms as $pCode) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => $pCode, 'module' => 'Agriculture']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => strtolower($roleCode).'_'.Str::random(5),
            'email' => Str::random(6).'@test.vn',
            'password' => Hash::make('password123'),
            'full_name' => $roleCode.' User',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_publishing_new_circular_restricts_warehouse_materials_and_preserves_historical_lookup(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop1 = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-CAT-01',
            'legal_name' => 'HTX Tân Tiến Test',
            'status' => 'ACTIVE',
        ]);

        $warehouse = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop1->id,
            'warehouse_code' => 'KHO-01',
            'name' => 'Kho Vật Tư 01',
            'status' => 'ACTIVE',
        ]);

        // Suppose material contains Mancozeb (initially ALLOWED in TT75-2025)
        $mancozebMat = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop1->id,
            'sku' => 'MAT-MCZ-01',
            'name' => 'Thuốc trừ nấm Dithane 80WP (Mancozeb)',
            'category' => 'PESTICIDE',
            'unit' => 'Kg',
            'safety_information' => ['active_ingredient' => 'Mancozeb', 'phi_days' => 14],
            'status' => 'ACTIVE',
        ]);

        MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop1->id,
            'material_id' => $mancozebMat->id,
            'warehouse_id' => $warehouse->id,
            'batch_number' => 'LOT-MCZ-2026',
            'quantity' => 50,
            'initial_quantity' => 50,
            'unit_cost' => 150000,
            'status' => 'AVAILABLE',
        ]);

        $sysAdmin = $this->seedRolesAndUsers($coop1, 'SYSTEM_ADMIN', [
            'AGRICULTURE.READ', 'AGRICULTURE.UPDATE', 'INVENTORY.READ', 'INVENTORY.CREATE',
        ]);
        $storekeeper = $this->seedRolesAndUsers($coop1, 'STOREKEEPER', [
            'AGRICULTURE.READ', 'INVENTORY.READ', 'INVENTORY.CREATE', 'INVENTORY.APPROVE',
        ]);

        // Non-admin cannot publish national circular
        $this->actingAs($storekeeper, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/versions/import-preview', [
                'ingredients' => [
                    ['canonical_name' => 'Mancozeb', 'regulatory_status' => 'BANNED'],
                ],
            ])
            ->assertStatus(403);

        // 1. Preview diff as SYSTEM_ADMIN
        $previewRes = $this->actingAs($sysAdmin, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/versions/import-preview', [
                'ingredients' => [
                    ['canonical_name' => 'Mancozeb', 'regulatory_status' => 'BANNED'],
                    ['canonical_name' => 'Flonicamid', 'regulatory_status' => 'ALLOWED'],
                ],
            ]);
        $previewRes->assertStatus(200);
        $previewRes->assertJsonPath('data.newly_banned_from_allowed_count', 1);
        $previewRes->assertJsonPath('data.affected_materials_count', 1);

        // 2. Create draft circular effective 2027-01-01
        $createRes = $this->actingAs($sysAdmin, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/versions', [
                'version_code' => 'TT99-2027-BNNMT',
                'legal_document_no' => 'Thông tư 99/2027/TT-BNNMT',
                'name' => 'Danh mục cập nhật 2027',
                'effective_from' => '2027-01-01',
                'inherit_current' => true,
                'ingredients' => [
                    ['canonical_name' => 'Mancozeb', 'regulatory_status' => 'BANNED', 'default_phi_days' => 999],
                ],
            ]);
        $createRes->assertStatus(201);
        $newVersionId = $createRes->json('data.id');

        // 3. Publish circular -> dispatches ScanInventoryRegulatoryJob (sync in testing)
        $publishRes = $this->actingAs($sysAdmin, 'sanctum')
            ->postJson("/api/v1/agrochemical-catalog/versions/{$newVersionId}/publish");
        $publishRes->assertStatus(200);
        $publishRes->assertJsonPath('data.status', 'PUBLISHED');

        // 4. Verify warehouse material is now REGULATORY_RESTRICTED and StockIssue blocks it
        $this->assertDatabaseHas('materials', [
            'id' => $mancozebMat->id,
            'regulatory_status' => 'REGULATORY_RESTRICTED',
        ]);

        $materialsApiRes = $this->actingAs($storekeeper, 'sanctum')
            ->getJson('/api/v1/materials')
            ->assertStatus(200);
        $restrictedItem = collect($materialsApiRes->json('data'))->firstWhere('id', $mancozebMat->id);
        $this->assertNotNull($restrictedItem);
        $this->assertSame('REGULATORY_RESTRICTED', $restrictedItem['regulatory_status'] ?? null);
        $this->assertNotEmpty($restrictedItem['restricted_reason'] ?? null);
        $this->assertNotEmpty($restrictedItem['active_ingredient_id'] ?? null);

        $issueRes = $this->actingAs($storekeeper, 'sanctum')
            ->postJson('/api/v1/stock-issues', [
                'warehouse_id' => $warehouse->id,
                'issue_date' => '2027-01-05',
                'lines' => [
                    [
                        'material_id' => $mancozebMat->id,
                        'quantity' => 5,
                        'unit_price' => 150000,
                    ],
                ],
            ]);
        $issueRes->assertStatus(422);
        $this->assertSame('ERR_MATERIAL_REGULATORY_RESTRICTED', $issueRes->json('error.code') ?? $issueRes->json('code'));

        // 5. Time-Travel check: historical log dated 2026-06-15 uses TT75-2025-BNNMT where Mancozeb was ALLOWED
        $catalogService = app(AgrochemicalCatalogService::class);
        $historicalMatch = $catalogService->detectBannedIngredient('Mancozeb', Carbon::parse('2026-06-15'), $coop1->id);
        $this->assertNull($historicalMatch);

        $currentMatch = $catalogService->detectBannedIngredient('Mancozeb', Carbon::parse('2027-01-05'), $coop1->id);
        $this->assertNotNull($currentMatch);
        $this->assertSame('TT99-2027-BNNMT', $currentMatch['version_code']);
    }

    public function test_cooperative_dictionary_promotion_and_tenant_isolation(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop1 = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-T1',
            'legal_name' => 'HTX 1',
            'status' => 'ACTIVE',
        ]);
        $coop2 = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-T2',
            'legal_name' => 'HTX 2',
            'status' => 'ACTIVE',
        ]);

        $officer1 = $this->seedRolesAndUsers($coop1, 'AGRICULTURE_OFFICER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);
        $officer2 = $this->seedRolesAndUsers($coop2, 'AGRICULTURE_OFFICER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);

        // Cannot promote a nationally banned ingredient
        $this->actingAs($officer1, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/ingredients/promote', [
                'canonical_name' => 'Carbosulfan 20EC',
                'default_phi_days' => 7,
            ])
            ->assertStatus(422);

        // Officer 1 promotes a new valid cooperative ingredient & custom rule
        $promoteRes = $this->actingAs($officer1, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/ingredients/promote', [
                'canonical_name' => 'Tolfenpyrad 15EC',
                'aliases' => ['bactra', 'tolfenpyrad'],
                'category' => 'CHEMICAL',
                'resistance_group' => 'IRAC 21A',
                'formulation' => 'EC',
                'compatibility_tags' => ['CHEM_INSECTICIDE'],
                'default_phi_days' => 5,
            ]);
        $promoteRes->assertStatus(201);
        $this->assertSame($coop1->id, $promoteRes->json('data.cooperative_id'));

        $ruleRes = $this->actingAs($officer1, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/rules', [
                'match_type' => 'INGREDIENT_PAIR',
                'left_key' => 'TOLFENPYRAD',
                'right_key' => 'SULFUR',
                'severity' => 'CAUTION',
                'reason' => 'Tránh pha Tolfenpyrad với Lưu huỳnh khi trời nắng.',
            ]);
        $ruleRes->assertStatus(201);
        $coop1RuleId = $ruleRes->json('data.id');

        // Officer 2 (different tenant) must NOT see Coop 1's promoted ingredient or toggle Coop 1's rule
        $coop2Bundle = $this->actingAs($officer2, 'sanctum')->getJson('/api/v1/agrochemical-catalog/bundle');
        $coop2Bundle->assertStatus(200);
        $names = collect($coop2Bundle->json('data.ingredients'))->pluck('canonical_name')->all();
        $this->assertNotContains('Tolfenpyrad 15EC', $names);

        $this->actingAs($officer2, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/rules/{$coop1RuleId}", ['is_active' => false])
            ->assertStatus(403);

        // --- Phase 3 assertions: Edit / Soft-Deactivate Cooperative Ingredient, Warehouse Audit, Version Diff ---
        $coop1IngredientId = $promoteRes->json('data.id');
        $nationalIng = PesticideActiveIngredientModel::whereNull('cooperative_id')->firstOrFail();

        // 1. National ingredient is immutable via cooperative PATCH endpoint (403)
        $this->actingAs($officer1, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/ingredients/{$nationalIng->id}", ['default_phi_days' => 1])
            ->assertStatus(403);

        // 2. Cross-tenant officer2 cannot edit or deactivate coop1's ingredient (403)
        $this->actingAs($officer2, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/ingredients/{$coop1IngredientId}", ['default_phi_days' => 9])
            ->assertStatus(403);
        $this->actingAs($officer2, 'sanctum')
            ->deleteJson("/api/v1/agrochemical-catalog/ingredients/{$coop1IngredientId}")
            ->assertStatus(403);

        // 3. Updating with banned alias is blocked (422)
        $this->actingAs($officer1, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/ingredients/{$coop1IngredientId}", [
                'aliases' => ['Chlorpyrifos-ethyl'],
            ])
            ->assertStatus(422);

        // 4. Valid cooperative update persists + writes audit log
        $this->actingAs($officer1, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/ingredients/{$coop1IngredientId}", [
                'default_phi_days' => 10,
                'regulatory_status' => 'RESTRICTED',
                'crop_scopes' => ['Ớt chuông', 'Cà chua'],
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.default_phi_days', 10)
            ->assertJsonPath('data.regulatory_status', 'RESTRICTED');

        $this->assertDatabaseHas('audit_events', [
            'action' => 'AGROCHEM_COOP_INGREDIENT_UPDATED',
            'entity_id' => $coop1IngredientId,
            'cooperative_id' => $coop1->id,
        ]);

        // 5. Warehouse audit isolates tenants and detects unlinked pesticides with fuzzy suggestion
        $abamectin = PesticideActiveIngredientModel::where('canonical_name', 'Abamectin')->firstOrFail();
        MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop1->id,
            'sku' => 'BVTV-UNLINKED-01',
            'name' => 'Thuốc trừ sâu Abamectin 1.8EC',
            'category' => 'PESTICIDE',
            'unit' => 'chai_1L',
            'status' => 'ACTIVE',
            'safety_information' => ['active_ingredient' => 'Abamectin'],
        ]);

        $audit1 = $this->actingAs($officer1, 'sanctum')
            ->getJson('/api/v1/agrochemical-catalog/warehouse-audit')
            ->assertStatus(200);
        $this->assertSame(1, (int) $audit1->json('data.unlinked_count'));
        $this->assertSame($abamectin->id, $audit1->json('data.unlinked_pesticide_materials.0.suggested_ingredient_id'));

        $audit2 = $this->actingAs($officer2, 'sanctum')
            ->getJson('/api/v1/agrochemical-catalog/warehouse-audit')
            ->assertStatus(200);
        $this->assertSame(0, (int) $audit2->json('data.unlinked_count'));

        // 6. Soft deactivate keeps DB record (R-SYS-002) with is_active = false
        $this->actingAs($officer1, 'sanctum')
            ->deleteJson("/api/v1/agrochemical-catalog/ingredients/{$coop1IngredientId}")
            ->assertStatus(200)
            ->assertJsonPath('data.is_active', false);

        $this->assertDatabaseHas('pesticide_active_ingredients', [
            'id' => $coop1IngredientId,
            'is_active' => false,
        ]);

        // 7. Version diff endpoint returns valid structure
        $activeVer = PesticideCatalogVersionModel::where('status', 'PUBLISHED')->firstOrFail();
        $this->actingAs($officer1, 'sanctum')
            ->getJson("/api/v1/agrochemical-catalog/versions/{$activeVer->id}/diff")
            ->assertStatus(200)
            ->assertJsonPath('data.target_version.id', $activeVer->id);
    }

    public function test_p0_p1_draft_version_lifecycle_scheduled_source_url_category_and_zero_banned_guard(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-P0P1-01',
            'legal_name' => 'HTX Kiểm Thử P0 P1',
            'status' => 'ACTIVE',
        ]);

        $criteriaAdmin = $this->seedRolesAndUsers($coop, 'CRITERIA_ADMIN', [
            'AGRICULTURE.READ', 'AGRICULTURE.UPDATE', 'OCOP_CRITERIA.READ',
        ]);
        $htxOwner = $this->seedRolesAndUsers($coop, 'HTX_OWNER', [
            'AGRICULTURE.READ', 'AGRICULTURE.UPDATE',
        ]);
        $officer = $this->seedRolesAndUsers($coop, 'AGRICULTURE_OFFICER', [
            'AGRICULTURE.READ', 'AGRICULTURE.UPDATE',
        ]);

        // P0-1: previewImport accepts FERTILIZER & ADJUVANT and returns normalized FE keys
        $previewRes = $this->actingAs($criteriaAdmin, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/versions/import-preview', [
                'ingredients' => [
                    [
                        'canonical_name' => 'Calcium Nitrate Foliar',
                        'regulatory_status' => 'ALLOWED',
                        'category' => 'FERTILIZER',
                    ],
                    [
                        'canonical_name' => 'Silicone Surfactant',
                        'regulatory_status' => 'ALLOWED',
                        'category' => 'ADJUVANT',
                    ],
                ],
            ]);
        $previewRes->assertStatus(200)
            ->assertJsonPath('data.new_additions_count', 2)
            ->assertJsonPath('data.base_version.version_code', 'TT75-2025-BNNMT');

        // P1 safety guard: inherit_current=false with 0 banned ingredients blocked without explicit confirmation
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/versions', [
                'version_code' => 'TT-UNSAFE-ZERO-BANNED',
                'name' => 'Bản thử không kế thừa thiếu chất cấm',
                'effective_from' => '2028-01-01',
                'inherit_current' => false,
                'ingredients' => [
                    ['canonical_name' => 'Calcium Nitrate Foliar', 'regulatory_status' => 'ALLOWED', 'category' => 'FERTILIZER'],
                ],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_CATALOG_ZERO_BANNED_UNCONFIRMED');

        // P0-2 & P0-3: status=SCHEDULED and source_url persist properly, FERTILIZER accepted
        $createRes = $this->actingAs($criteriaAdmin, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/versions', [
                'version_code' => 'TT88-2027-BNNMT',
                'legal_document_no' => 'Thông tư 88/2027/TT-BNNMT',
                'name' => 'Danh mục BVTV dự kiến 2027',
                'source_url' => 'https://vbpl.vn/bnnptnt/tt88-2027',
                'effective_from' => '2027-06-01',
                'status' => 'SCHEDULED',
                'inherit_current' => true,
                'ingredients' => [
                    [
                        'canonical_name' => 'Calcium Nitrate Foliar',
                        'regulatory_status' => 'ALLOWED',
                        'category' => 'FERTILIZER',
                        'default_phi_days' => 0,
                    ],
                ],
            ]);
        $createRes->assertStatus(201)
            ->assertJsonPath('data.status', 'SCHEDULED')
            ->assertJsonPath('data.source_url', 'https://vbpl.vn/bnnptnt/tt88-2027');

        $draftId = (string) $createRes->json('data.id');

        // Lower-privilege role (AGRICULTURE_OFFICER) cannot edit/delete/inspect unpublished version (403)
        $this->actingAs($officer, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/versions/{$draftId}", ['status' => 'DRAFT'])
            ->assertStatus(403);
        $this->actingAs($officer, 'sanctum')
            ->getJson("/api/v1/agrochemical-catalog/ingredients?version_id={$draftId}")
            ->assertStatus(403);

        // Multi-tenant isolation (H2): HTX_OWNER cannot inspect unpublished national draft circulars (403)
        $this->actingAs($htxOwner, 'sanctum')
            ->getJson("/api/v1/agrochemical-catalog/ingredients?version_id={$draftId}&national_only=1")
            ->assertStatus(403);

        // Global CRITERIA_ADMIN CAN inspect unpublished draft circular
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->getJson("/api/v1/agrochemical-catalog/ingredients?version_id={$draftId}&national_only=1")
            ->assertStatus(200);

        // Cannot delete SCHEDULED before returning to DRAFT
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->deleteJson("/api/v1/agrochemical-catalog/versions/{$draftId}")
            ->assertStatus(422);

        // Unschedule SCHEDULED -> DRAFT and edit metadata
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/versions/{$draftId}", [
                'status' => 'DRAFT',
                'name' => 'Danh mục BVTV dự kiến 2027 (Đã chỉnh sửa)',
                'source_url' => 'https://vbpl.vn/bnnptnt/tt88-2027-rev2',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'DRAFT')
            ->assertJsonPath('data.name', 'Danh mục BVTV dự kiến 2027 (Đã chỉnh sửa)')
            ->assertJsonPath('data.source_url', 'https://vbpl.vn/bnnptnt/tt88-2027-rev2');

        // Add & update & delete individual ingredient inside DRAFT version
        $upsertRes = $this->actingAs($criteriaAdmin, 'sanctum')
            ->postJson("/api/v1/agrochemical-catalog/versions/{$draftId}/ingredients", [
                'canonical_name' => 'Flonicamid',
                'regulatory_status' => 'ALLOWED',
                'category' => 'CHEMICAL',
                'resistance_group' => 'IRAC 29',
                'formulation' => 'WG',
                'default_phi_days' => 5,
            ]);
        $upsertRes->assertStatus(201)
            ->assertJsonPath('data.canonical_name', 'Flonicamid')
            ->assertJsonPath('data.default_phi_days', 5);
        $draftIngId = (string) $upsertRes->json('data.id');

        // Inspect ingredients by version_id returns meta.catalog_version
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->getJson("/api/v1/agrochemical-catalog/ingredients?version_id={$draftId}&national_only=1")
            ->assertStatus(200)
            ->assertJsonPath('meta.catalog_version.id', $draftId);

        // Delete draft ingredient
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->deleteJson("/api/v1/agrochemical-catalog/versions/{$draftId}/ingredients/{$draftIngId}")
            ->assertStatus(200)
            ->assertJsonPath('data.deleted', true);
        $this->assertDatabaseMissing('pesticide_active_ingredients', ['id' => $draftIngId]);

        // Published version is immutable (cannot PATCH or DELETE)
        $publishedVer = PesticideCatalogVersionModel::where('status', 'PUBLISHED')->firstOrFail();
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/versions/{$publishedVer->id}", ['name' => 'Hack'])
            ->assertStatus(422);
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->deleteJson("/api/v1/agrochemical-catalog/versions/{$publishedVer->id}")
            ->assertStatus(422);

        // Delete unused DRAFT version succeeds & writes audit log
        $this->actingAs($criteriaAdmin, 'sanctum')
            ->deleteJson("/api/v1/agrochemical-catalog/versions/{$draftId}")
            ->assertStatus(200)
            ->assertJsonPath('data.deleted', true);
        $this->assertDatabaseMissing('pesticide_catalog_versions', ['id' => $draftId]);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'AGROCHEM_CATALOG_DRAFT_DELETED',
            'entity_id' => $draftId,
        ]);
    }

    public function test_p1_cooperative_tank_mix_rule_edit_and_tenant_isolation(): void
    {
        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop1 = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-RULE-1',
            'legal_name' => 'HTX Quy Tắc 1',
            'status' => 'ACTIVE',
        ]);
        $coop2 = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-RULE-2',
            'legal_name' => 'HTX Quy Tắc 2',
            'status' => 'ACTIVE',
        ]);

        $officer1 = $this->seedRolesAndUsers($coop1, 'AGRICULTURE_OFFICER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);
        $officer2 = $this->seedRolesAndUsers($coop2, 'AGRICULTURE_OFFICER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);

        $created = $this->actingAs($officer1, 'sanctum')
            ->postJson('/api/v1/agrochemical-catalog/rules', [
                'match_type' => 'INGREDIENT_PAIR',
                'left_key' => 'AZOXYSTROBIN',
                'right_key' => 'CALCIUM',
                'severity' => 'CAUTION',
                'reason' => 'Dễ kết tủa nhẹ trong nước cứng.',
            ])
            ->assertStatus(201);
        $ruleId = (string) $created->json('data.id');

        // Officer 1 edits full content of their cooperative rule
        $this->actingAs($officer1, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/rules/{$ruleId}", [
                'severity' => 'CRITICAL_CONFLICT',
                'reason' => 'Gây cháy lá ớt chuông nhà màng khi pha nồng độ cao.',
                'recommendation' => 'Tách riêng 2 bình, phun cách nhau 5 ngày.',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.severity', 'CRITICAL_CONFLICT')
            ->assertJsonPath('data.recommendation', 'Tách riêng 2 bình, phun cách nhau 5 ngày.');

        $this->assertDatabaseHas('audit_events', [
            'action' => 'TANK_MIX_RULE_UPDATED',
            'entity_id' => $ruleId,
            'cooperative_id' => $coop1->id,
        ]);

        // Cross-tenant officer 2 cannot edit coop1's rule (403)
        $this->actingAs($officer2, 'sanctum')
            ->patchJson("/api/v1/agrochemical-catalog/rules/{$ruleId}", [
                'reason' => 'Cross-tenant tamper attempt',
            ])
            ->assertStatus(403);
    }

    public function test_p2_circular_pdf_document_upload_sha256_download_and_rbac(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local']);

        $this->seed(AgrochemicalCatalogSeeder::class);

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-DOC-01',
            'legal_name' => 'HTX Minh Chứng PDF',
            'status' => 'ACTIVE',
        ]);

        $admin = $this->seedRolesAndUsers($coop, 'SYSTEM_ADMIN', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);
        $htxOwner = $this->seedRolesAndUsers($coop, 'HTX_OWNER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);
        $officer = $this->seedRolesAndUsers($coop, 'AGRICULTURE_OFFICER', ['AGRICULTURE.READ', 'AGRICULTURE.UPDATE']);

        $publishedVer = PesticideCatalogVersionModel::where('status', 'PUBLISHED')->firstOrFail();

        $pdfContent = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF";
        $fakePdf = UploadedFile::fake()->createWithContent('TT75_2025_BNNMT.pdf', $pdfContent);

        // Lower-privilege role (AGRICULTURE_OFFICER) cannot upload circular PDF (403)
        $this->actingAs($officer, 'sanctum')
            ->post("/api/v1/agrochemical-catalog/versions/{$publishedVer->id}/document", [
                'document' => $fakePdf,
            ])
            ->assertStatus(403);

        // Multi-tenant isolation (H2): tenant HTX_OWNER cannot overwrite national circular PDF (403)
        $this->actingAs($htxOwner, 'sanctum')
            ->post("/api/v1/agrochemical-catalog/versions/{$publishedVer->id}/document", [
                'document' => UploadedFile::fake()->createWithContent('TT75_2025_BNNMT.pdf', $pdfContent),
            ])
            ->assertStatus(403);

        // Global SYSTEM_ADMIN CAN upload national circular PDF -> stores SHA-256 + audit event
        $uploadRes = $this->actingAs($admin, 'sanctum')
            ->post("/api/v1/agrochemical-catalog/versions/{$publishedVer->id}/document", [
                'document' => UploadedFile::fake()->createWithContent('TT75_2025_BNNMT.pdf', $pdfContent),
            ]);

        $uploadRes->assertStatus(200)
            ->assertJsonPath('data.source_document.original_name', 'TT75_2025_BNNMT.pdf')
            ->assertJsonPath('data.source_document.sha256_hash', hash('sha256', $pdfContent));

        $this->assertDatabaseHas('audit_events', [
            'action' => 'AGROCHEM_CATALOG_DOCUMENT_ATTACHED',
            'entity_id' => $publishedVer->id,
        ]);

        // Authorized HTX user can stream/download published circular PDF
        $downloadRes = $this->actingAs($htxOwner, 'sanctum')
            ->get("/api/v1/agrochemical-catalog/versions/{$publishedVer->id}/document");
        $downloadRes->assertStatus(200);
        $this->assertSame('application/pdf', $downloadRes->headers->get('Content-Type'));

        // Retired version blocks replacing document (422)
        $publishedVer->update(['status' => 'RETIRED']);
        $this->actingAs($admin, 'sanctum')
            ->post("/api/v1/agrochemical-catalog/versions/{$publishedVer->id}/document", [
                'document' => UploadedFile::fake()->createWithContent('TT75_tamper.pdf', $pdfContent),
            ])
            ->assertStatus(422);
    }
}
