<?php

namespace Tests\Feature\Ocop;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class OcopDossierProgressAndExportTest extends TestCase
{
    use RefreshDatabase;

    private CooperativeModel $coopA;
    private CooperativeModel $coopB;
    private UserModel $ownerA;
    private UserModel $ownerB;
    private ProductModel $productA;
    private CriteriaVersionModel $version;
    private IndicatorModel $indicator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(\Database\Seeders\SystemReferenceSeeder::class);

        $this->coopA = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-TEST-A',
            'legal_name' => 'HTX Test A',
            'legal_information' => ['tax_code' => '1111111111', 'representative_name' => 'Ông A'],
            'contact_information' => ['address' => 'Đà Lạt', 'phone' => '0901111111'],
            'status' => 'ACTIVE',
        ]);

        $this->coopB = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-TEST-B',
            'legal_name' => 'HTX Test B',
            'status' => 'ACTIVE',
        ]);

        $ownerRole = RoleModel::where('code', 'HTX_OWNER')->firstOrFail();

        $this->ownerA = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopA->id,
            'username' => 'owner_a_ocop',
            'email' => 'ownera@test.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Owner A',
            'status' => 'ACTIVE',
        ]);
        $this->ownerA->roles()->sync([$ownerRole->id]);

        $this->ownerB = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopB->id,
            'username' => 'owner_b_ocop',
            'email' => 'ownerb@test.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Owner B',
            'status' => 'ACTIVE',
        ]);
        $this->ownerB->roles()->sync([$ownerRole->id]);

        $this->productA = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopA->id,
            'product_code' => 'PRD-A-01',
            'product_name' => 'Sản phẩm Test A',
            'category' => 'Rau, củ, quả, hạt tươi',
            'ocop_status' => 'CANDIDATE',
            'status' => 'ACTIVE',
        ]);

        $this->version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'TEST-QD1489',
            'name' => 'Bộ tiêu chí Test',
            'status' => 'PUBLISHED',
        ]);

        $group = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $this->version->id,
            'code' => 'GA',
            'name' => 'Phần A',
            'display_order' => 1,
        ]);

        $criterion = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $group->id,
            'code' => 'TC-A.1',
            'name' => 'Tiêu chí A1',
            'max_score' => 100,
            'mandatory' => true,
            'display_order' => 1,
        ]);

        $this->indicator = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $criterion->id,
            'code' => 'TC-A.1.1',
            'name' => 'Chỉ tiêu bắt buộc',
            'max_score' => 100,
            'mandatory' => true,
            'display_order' => 1,
        ]);
    }

    public function test_cannot_create_certified_product_without_decision(): void
    {
        $this->actingAs($this->ownerA, 'sanctum')
            ->postJson('/api/v1/products', [
                'product_code' => 'PRD-CERT-FAKE',
                'product_name' => 'Sản phẩm tự phong',
                'category' => 'Thực phẩm',
                'ocop_status' => 'CERTIFIED',
            ])
            ->assertStatus(422);
    }

    public function test_create_dossier_syncs_product_and_exports_pdf_docx_zip(): void
    {
        $createResp = $this->actingAs($this->ownerA, 'sanctum')
            ->postJson('/api/v1/ocop/applications', [
                'product_id' => $this->productA->id,
                'criteria_version_id' => $this->version->id,
                'target_star' => 4,
                'eval_level' => 'PROVINCE',
            ])
            ->assertStatus(201);

        $appId = $createResp->json('data.id');
        $this->assertNotEmpty($appId);

        // Product should now be linked to dossier and IN_EVALUATION
        $this->productA->refresh();
        $this->assertEquals($appId, $this->productA->dossier_id);
        $this->assertEquals('IN_EVALUATION', $this->productA->ocop_status);

        // Export PDF, DOCX, ZIP for Owner A
        $this->actingAs($this->ownerA, 'sanctum')
            ->get("/api/v1/ocop/applications/{$appId}/documents/export?type=FORM_01&format=pdf")
            ->assertStatus(200)
            ->assertHeader('Content-Type', 'application/pdf');

        $this->actingAs($this->ownerA, 'sanctum')
            ->get("/api/v1/ocop/applications/{$appId}/documents/export?type=FORM_01&format=docx")
            ->assertStatus(200);

        $this->actingAs($this->ownerA, 'sanctum')
            ->get("/api/v1/ocop/applications/{$appId}/documents/export?type=FULL_BUNDLE&format=zip")
            ->assertStatus(200)
            ->assertHeader('Content-Type', 'application/zip');

        // Cross-tenant export blocked (403)
        $this->actingAs($this->ownerB, 'sanctum')
            ->get("/api/v1/ocop/applications/{$appId}/documents/export?type=FORM_01&format=pdf")
            ->assertStatus(403);
    }
}
