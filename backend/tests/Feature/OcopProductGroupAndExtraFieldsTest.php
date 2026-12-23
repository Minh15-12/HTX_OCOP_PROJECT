<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class OcopProductGroupAndExtraFieldsTest extends TestCase
{
    private function createAuthUser(): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_'.Str::random(5),
            'legal_name' => 'HTX Test Phase 2',
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['name' => 'HTX_OWNER'],
            ['id' => (string) Str::uuid(), 'code' => 'HTX_OWNER', 'display_name' => 'HTX_OWNER', 'description' => 'HTX_OWNER']
        );

        $permCodes = [
            'PRODUCT.READ',
            'PRODUCT.CREATE',
            'PRODUCT.UPDATE',
            'OCOP_APPLICATION.READ',
            'OCOP_APPLICATION.CREATE',
            'OCOP_APPLICATION.UPDATE',
        ];
        $permIds = [];
        foreach ($permCodes as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'OCOP']
            );
            $permIds[] = $perm->id;
        }
        $role->permissions()->syncWithoutDetaching($permIds);

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'p2_'.Str::random(4),
            'email' => 'p2_'.Str::random(4).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Test Phase 2',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);
        $token = $user->createToken('test_token')->plainTextToken;

        return [
            'coop' => $coop,
            'headers' => ['Authorization' => 'Bearer '.$token],
        ];
    }

    public function test_product_group_code_normalized_persisted_filtered_and_cleared(): void
    {
        $ctx = $this->createAuthUser();

        $createRes = $this->withHeaders($ctx['headers'])->postJson('/api/v1/products', [
            'product_code' => 'PRD-SP07-01',
            'product_name' => 'Hồng treo gió Đà Lạt',
            'category' => 'Thực phẩm chế biến (Sấy khô, đóng hộp, gia vị)',
            'product_group_code' => 'sp-7',
        ]);
        $createRes->assertStatus(201)
            ->assertJsonPath('data.product_group_code', 'SP07');

        $productId = $createRes->json('data.id');

        $listMatch = $this->withHeaders($ctx['headers'])->getJson('/api/v1/products?product_group_code=7');
        $listMatch->assertOk()->assertJsonCount(1, 'data');

        $listMiss = $this->withHeaders($ctx['headers'])->getJson('/api/v1/products?product_group_code=SP01');
        $listMiss->assertOk()->assertJsonCount(0, 'data');

        $updateRes = $this->withHeaders($ctx['headers'])->patchJson("/api/v1/products/{$productId}", [
            'product_group_code' => 'sp-27',
        ]);
        $updateRes->assertOk()->assertJsonPath('data.product_group_code', 'SP27');

        $clearRes = $this->withHeaders($ctx['headers'])->patchJson("/api/v1/products/{$productId}", [
            'product_group_code' => null,
        ]);
        $clearRes->assertOk()->assertJsonPath('data.product_group_code', null);
    }

    public function test_dossier_extra_fields_persisted_merged_and_sanitized(): void
    {
        $ctx = $this->createAuthUser();

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'product_code' => 'PRD-EF-01',
            'product_name' => 'Trà Ô long túi lọc',
            'category' => 'Đồ uống không cồn',
            'product_group_code' => 'SP11',
            'status' => 'ACTIVE',
        ]);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'V-EF-2026',
            'name' => 'Bộ tiêu chí thử nghiệm extra fields',
            'product_group_code' => 'SP11',
            'custom_fields_schema' => [
                ['key' => 'altitude_m', 'label' => 'Độ cao vùng trồng (m)', 'type' => 'number', 'required' => true],
                ['key' => 'drying_note', 'label' => 'Ghi chú chế biến', 'type' => 'textarea', 'required' => false],
            ],
            'status' => 'PUBLISHED',
        ]);

        $createRes = $this->withHeaders($ctx['headers'])->postJson('/api/v1/ocop/applications', [
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'extra_fields' => [
                'altitude_m' => 1500,
                'bad-key!' => 'should drop',
                'nested_obj' => ['a' => 1],
            ],
        ]);
        $createRes->assertStatus(201)
            ->assertJsonPath('data.extra_fields.altitude_m', 1500)
            ->assertJsonMissingPath('data.extra_fields.nested_obj');

        $appId = $createRes->json('data.id');

        $patchRes = $this->withHeaders($ctx['headers'])->patchJson("/api/v1/ocop/applications/{$appId}", [
            'extra_fields' => [
                'drying_note' => 'Sấy lạnh 48h',
            ],
        ]);
        $patchRes->assertOk()
            ->assertJsonPath('data.extra_fields.altitude_m', 1500)
            ->assertJsonPath('data.extra_fields.drying_note', 'Sấy lạnh 48h');

        $detailRes = $this->withHeaders($ctx['headers'])->getJson("/api/v1/ocop/applications/{$appId}");
        $detailRes->assertOk()
            ->assertJsonPath('data.extra_fields.altitude_m', 1500)
            ->assertJsonPath('data.extra_fields.drying_note', 'Sấy lạnh 48h');
    }
}
