<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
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

class Phase1ContractIntegrityTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->artisan('db:seed', ['--class' => 'SystemReferenceSeeder']);
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local']);
    }

    private function createCoopUser(string $roleCode = 'HTX_OWNER'): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-P1-'.Str::random(5),
            'legal_name' => 'HTX Kiểm Thử Giai Đoạn 1',
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::where('code', $roleCode)->firstOrFail();

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'p1_'.Str::random(6),
            'email' => 'p1_'.Str::random(6).'@htxtest.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Phase 1 Tester',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);
        $token = $user->createToken('test')->plainTextToken;

        return [$coop, $user, $token];
    }

    public function test_t11_update_harvest_persists_quality_information_and_farming_log_accepts_technical_fields(): void
    {
        [$coop, $user, $token] = $this->createCoopUser('HTX_OWNER');

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-P1-01',
            'name' => 'Vùng trồng thử nghiệm P1',
            'crop' => 'Ớt chuông',
            'area' => 10,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-P1-01',
            'area' => 1000,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ thử nghiệm P1',
            'crop' => 'Ớt chuông',
            'start_date' => '2026-07-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'ACTIVE',
        ]);

        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-10',
            'quantity' => 500,
            'unit' => 'kg',
            'grade' => 'GRADE_A',
            'quality_information' => ['grade_a_kg' => 500],
        ]);

        $patchRes = $this->withToken($token)->patchJson("/api/v1/harvests/{$harvest->id}", [
            'quantity' => 600,
            'grade' => 'GRADE_B',
            'grade_a_kg' => 0,
            'grade_b_kg' => 550,
            'reject_kg' => 50,
            'brix_level' => 6.8,
            'uniformity_rate' => 88.5,
        ]);

        $patchRes->assertStatus(200);
        $freshHarvest = $harvest->fresh();
        $this->assertEquals('GRADE_B', $freshHarvest->grade);
        $this->assertEquals(550.0, (float) ($freshHarvest->quality_information['grade_b_kg'] ?? -1));
        $this->assertEquals(50.0, (float) ($freshHarvest->quality_information['reject_kg'] ?? -1));
        $this->assertEquals(6.8, (float) ($freshHarvest->quality_information['brix_level'] ?? -1));
        $this->assertEquals(88.5, (float) ($freshHarvest->quality_information['uniformity_rate'] ?? -1));

        $logRes = $this->withToken($token)->postJson('/api/v1/farming-logs', [
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'FERTILIZATION',
            'activity_date' => '2026-09-10',
            'description' => 'Tưới dinh dưỡng nhỏ giọt Israel',
            'fertigation_method' => 'DRIP_ISRAEL',
            'ec_solution' => 2.3,
            'ec_drain' => 2.5,
            'ph_solution' => 5.9,
            'tank_composition' => ['tank_a' => 'Ca-NO3', 'tank_b' => 'K-Mg'],
            'water_volume_liters' => 1200,
            'application_equipment' => 'Que ghim Netafim',
            'client_uuid' => (string) Str::uuid(),
        ]);

        $logRes->assertStatus(201);
        $logRes->assertJsonPath('data.fertigation_method', 'DRIP_ISRAEL');
        $logRes->assertJsonPath('data.ec_solution', 2.3);
        $logRes->assertJsonPath('data.ph_solution', 5.9);
    }

    public function test_t12_public_traceability_returns_empty_journey_without_fabricating_stages(): void
    {
        [$coop] = $this->createCoopUser('HTX_OWNER');

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-EMPTY-01',
            'name' => 'Vùng trồng trống nhật ký',
            'crop' => 'Cà phê Arabica',
            'area' => 15,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-EMPTY-01',
            'area' => 1500,
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Cà phê 2026',
            'crop' => 'Cà phê Arabica',
            'start_date' => '2026-05-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'ACTIVE',
        ]);

        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-10-15',
            'quantity' => 300,
            'unit' => 'KG',
            'grade' => 'GRADE_A',
        ]);

        $lot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT-EMPTY-'.strtoupper(Str::random(4)),
            'harvest_id' => $harvest->id,
            'quantity' => 300,
            'unit' => 'KG',
            'status' => 'AVAILABLE',
        ]);

        $res = $this->getJson("/api/v1/public/trace/{$lot->lot_code}");
        $res->assertStatus(200);
        $this->assertSame([], $res->json('data.farming_journey'));
        $this->assertNull($res->json('data.product.brix_level'));
        $this->assertNull($res->json('data.product.weighing_slip_code'));
        $this->assertEquals((float) $harvest->fresh()->cold_storage_temp_c, $res->json('data.cold_chain.cold_storage_temp_c'));
    }

    public function test_t13_ocop_evidence_contracts_and_application_detail_readiness_work_end_to_end(): void
    {
        [$coop, $user, $token] = $this->createCoopUser('HTX_OWNER');

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'TEST-P1-QD1489',
            'name' => 'Bộ tiêu chí QĐ 1489 Test',
            'status' => 'PUBLISHED',
        ]);

        $group = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'code' => 'GA',
            'name' => 'Phần A',
            'display_order' => 1,
        ]);

        $criterion = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $group->id,
            'code' => 'TC-A.1',
            'name' => 'Tổ chức sản xuất',
            'max_score' => 40,
            'mandatory' => true,
            'display_order' => 1,
        ]);

        $indicator = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $criterion->id,
            'code' => 'TC-A.1.1',
            'name' => 'Vùng nguyên liệu tập trung',
            'max_score' => 10,
            'mandatory' => true,
            'display_order' => 1,
        ]);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-P1-OCOP',
            'product_name' => 'Ớt chuông P1',
            'category' => 'Rau củ quả tươi',
            'status' => 'ACTIVE',
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-P1-001',
            'application_type' => 'FIRST_TIME',
            'status' => 'DRAFT',
            'target_star' => 4,
            'eval_year' => 2026,
            'eval_level' => 'PROVINCE',
        ]);

        // 1. Upload standalone vault evidence
        $vaultRes = $this->withToken($token)->post('/api/v1/ocop/evidences', [
            'title' => 'Giấy VietGAP kho số',
            'evidence_type' => 'CERTIFICATE',
            'file' => UploadedFile::fake()->createWithContent('vietgap.pdf', "%PDF-1.4\n1 0 obj\n<< /Title (VietGAP) >>\nendobj\n%%EOF\n"),
        ]);
        $vaultRes->assertStatus(201);
        $vaultEvidenceId = $vaultRes->json('data.id');

        // 2. Link by indicator code string ('TC-A.1.1') instead of UUID
        $linkRes = $this->withToken($token)->postJson("/api/v1/ocop/evidences/{$vaultEvidenceId}/links", [
            'indicator_id' => 'TC-A.1.1',
        ]);
        $linkRes->assertStatus(201);
        $this->assertEquals($indicator->id, $linkRes->json('data.indicator_id'));

        // 3. Attach vault evidence to dossier using evidence_id
        $attachRes = $this->withToken($token)->postJson("/api/v1/ocop/applications/{$app->id}/evidences/attach", [
            'evidence_id' => $vaultEvidenceId,
            'indicator_id' => 'TC-A.1.1',
        ]);
        $attachRes->assertStatus(201);

        // 4. Replace version using replacement_reason
        $replaceRes = $this->withToken($token)->post("/api/v1/ocop/evidences/{$vaultEvidenceId}/versions", [
            'file' => UploadedFile::fake()->createWithContent('vietgap-v2.pdf', "%PDF-1.4\n1 0 obj\n<< /Title (VietGAP v2) >>\nendobj\n%%EOF\n"),
            'replacement_reason' => 'Bổ sung trang đóng dấu mộc đỏ',
        ]);
        $replaceRes->assertStatus(201);

        // 5. Application detail resource exposes readiness, alerts, target_star, overall_percentage
        $detailRes = $this->withToken($token)->getJson("/api/v1/ocop/applications/{$app->id}");
        $detailRes->assertStatus(200);
        $detailRes->assertJsonPath('data.target_star', 4);
        $this->assertIsArray($detailRes->json('data.readiness'));
        $this->assertIsArray($detailRes->json('data.alerts'));
        $this->assertArrayHasKey('overall_percentage', $detailRes->json('data.progress'));
    }
}
