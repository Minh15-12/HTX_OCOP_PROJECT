<?php

namespace Tests\Feature\Ocop;

use Database\Seeders\OcopSweetPalermoCriteriaSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Constants\StarThresholds;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Modules\Report\Infrastructure\Persistence\Models\GeneratedDocumentModel;
use Tests\TestCase;

class OcopSweetPalermoIntegrationTest extends TestCase
{
    private function setupTestEnvironment(): array
    {
        // 1. Seed Sweet Palermo Criteria Version
        $this->seed(OcopSweetPalermoCriteriaSeeder::class);
        $version = CriteriaVersionModel::where('version_code', OcopSweetPalermoCriteriaSeeder::VERSION_CODE)->first();

        // 2. Create HTX Tân Tiến Cooperative
        $cooperative = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-TANTIEN-DALAT',
            'legal_name' => 'Hợp tác xã Dịch vụ Nông nghiệp Tổng hợp Tân Tiến',
            'display_name' => 'HTX Nông nghiệp Tân Tiến',
            'legal_information' => [
                'representative_name' => 'Nguyễn Văn Tân',
                'representative_title' => 'Giám đốc Hợp tác xã',
                'license_no' => '5801234567 do UBND Thành phố Đà Lạt cấp ngày 10/10/2018',
            ],
            'contact_information' => [
                'address' => 'Tổ Hòn Bồ, Phường 12, Thành phố Đà Lạt, Tỉnh Lâm Đồng',
                'phone' => '0987 654 321',
                'email' => 'htx@tantien.vn',
                'website' => 'https://htxtantien.vn',
            ],
            'status' => 'ACTIVE',
        ]);

        // 3. Create Product: Ớt chuông Sweet Palermo Đỏ Đà Lạt
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperative->id,
            'product_code' => 'SP-PALERMO-RED-01',
            'product_name' => 'Ớt chuông Sweet Palermo Đỏ Đà Lạt',
            'category' => 'FOOD',
            'brand' => 'Rau Đà Lạt',
            'specification' => [
                'brix' => 8.5,
                'weight_per_fruit' => '100 - 150g',
                'length' => '20 - 25cm',
                'color' => 'Đỏ tươi tự nhiên',
                'packaging' => 'Khay giấy ép 500g, màng bọc sinh học tự hủy',
            ],
            'quality_information' => [
                'vietgap' => [
                    'cert_number' => 'VICB-2024-GAP-0128',
                    'valid_until' => '2027-01-14',
                    'certifying_body' => 'VICB',
                ],
                'trademark' => 'Nhãn hiệu chứng nhận Rau Đà Lạt',
            ],
            'status' => 'ACTIVE',
        ]);

        // 4. Create User and Role
        $role = RoleModel::firstOrCreate(
            ['name' => 'HTX_OWNER'],
            ['id' => (string) Str::uuid(), 'code' => 'HTX_OWNER', 'display_name' => 'Chủ nhiệm HTX', 'description' => 'Quản trị HTX']
        );

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'tantien_'.Str::random(4),
            'email' => 'tan_'.Str::random(4).'@tantien.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Nguyễn Văn Tân',
            'cooperative_id' => $cooperative->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->attach($role->id);
        $token = $user->createToken('test_auth_token')->plainTextToken;

        // 4.5 Ensure product attributes & create real operational HTX fixtures (no silent mocking)
        $existingQual = is_array($product->quality_information) ? $product->quality_information : [];
        $existingVietgap = is_array($existingQual['vietgap'] ?? null) ? $existingQual['vietgap'] : [];
        $product->update([
            'gtin_barcode' => $product->gtin_barcode ?: '8938509988011',
            'standard_applied' => $product->standard_applied ?: 'TCCS 01:2025/HTXTT',
            'description' => $product->description ?: 'Ớt chuông ngọt Sweet Palermo canh tác nhà màng tại Đà Lạt.',
            'specification' => array_merge(is_array($product->specification) ? $product->specification : [], [
                'packaging' => 'Hộp PET 500g đạt chuẩn ghi nhãn & tem QR GS1',
                'brix' => 8.5,
            ]),
            'quality_information' => array_merge($existingQual, [
                'trademark' => $existingQual['trademark'] ?? 'Sweet Palermo Tân Tiến Đà Lạt',
                'vietgap' => array_merge($existingVietgap, [
                    'cert_number' => $existingVietgap['cert_number'] ?? 'VICB-2024-GAP-0128',
                    'valid_until' => $existingVietgap['valid_until'] ?? now()->addYear()->format('Y-m-d'),
                ]),
            ]),
        ]);

        Storage::fake('local');

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperative->id,
            'unit_code' => 'PU-DALAT-01',
            'name' => 'Vùng trồng nhà màng Phường 12, Đà Lạt',
            'crop' => 'Ớt chuông Sweet Palermo',
            'area' => 280.0,
            'location' => ['province' => 'Lâm Đồng', 'ward' => 'Phường 12, TP Đà Lạt'],
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'THUA-DL-001',
            'land_relation' => ['owner' => 'Nguyễn Văn Tân'],
            'area' => 280.0,
            'status' => 'ACTIVE',
        ]);

        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperative->id,
            'member_code' => 'XV-TT-001',
            'identity_information' => [
                'full_name' => 'Nguyễn Văn Tân',
                'address' => 'Phường 12, TP Đà Lạt, Lâm Đồng',
            ],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);

        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Đông Xuân 2026',
            'crop' => 'Ớt chuông Sweet Palermo',
            'start_date' => now()->subMonths(3)->format('Y-m-d'),
            'expected_end_date' => now()->addMonths(2)->format('Y-m-d'),
            'status' => 'ACTIVE',
        ]);

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperative->id,
            'sku' => 'VT-BIO-01',
            'name' => 'Chế phẩm sinh học Neem Oil',
            'category' => 'PESTICIDE',
            'unit' => 'LITER',
            'safety_information' => ['phi_days' => 5],
            'status' => 'ACTIVE',
        ]);

        $farmingLog = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->subDays(14)->format('Y-m-d'),
            'description' => 'Phun chế phẩm sinh học phòng trừ bọ trĩ',
            'performed_by' => $user->id,
        ]);

        PhiCalculationModel::create([
            'id' => (string) Str::uuid(),
            'farming_log_id' => $farmingLog->id,
            'material_id' => $material->id,
            'application_date' => now()->subDays(14)->format('Y-m-d'),
            'configured_phi_days' => 5,
            'safety_date' => now()->subDays(9)->format('Y-m-d'),
            'status' => 'SAFE',
        ]);

        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => now()->subDays(2)->format('Y-m-d'),
            'quantity' => 125000.0,
            'unit' => 'KG',
        ]);

        $lot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT-PLM-2026-001',
            'harvest_id' => $harvest->id,
            'quantity' => 125000.0,
            'unit' => 'KG',
            'status' => 'ACTIVE',
        ]);
        $lot->products()->attach($product->id);

        // 5. Create Ocop Application
        $application = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperative->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-OCOP-2026-PLM01',
            'application_type' => 'NEW',
            'status' => 'DRAFT',
        ]);

        // 5.1 Attach real vault evidences with physical files on disk
        $fixtureEvidences = [
            ['type' => 'ENVIRONMENTAL', 'title' => 'Hồ sơ Cam kết Bảo vệ môi trường HTX', 'file' => 'bvmt.pdf'],
            ['type' => 'MARKET_CONTRACT', 'title' => 'Hợp đồng bao tiêu siêu thị WinMart & Bách Hóa Xanh', 'file' => 'hop_dong_bao_tieu.pdf'],
            ['type' => 'PRODUCT_STORY', 'title' => 'Câu chuyện sản phẩm Sweet Palermo Đà Lạt', 'file' => 'cau_chuyen_san_pham.pdf'],
            ['type' => 'LAB_TEST', 'title' => 'Phiếu kết quả kiểm nghiệm ISO 17025 ATTP', 'file' => 'kiem_nghiem_iso17025.pdf'],
            ['type' => 'PACKAGING_LABEL', 'title' => 'Thiết kế bao bì & Tem QR truy xuất GS1', 'file' => 'bao_bi_qr.pdf'],
        ];
        foreach ($fixtureEvidences as $fev) {
            $evId = (string) Str::uuid();
            $verId = (string) Str::uuid();
            $fileRef = "evidences/{$cooperative->id}/{$application->id}/{$fev['file']}";
            $pdfBytes = "%PDF-1.4\n% Fixture PDF {$fev['type']}\n";
            Storage::disk('local')->put($fileRef, $pdfBytes);

            $ev = EvidenceModel::create([
                'id' => $evId,
                'cooperative_id' => $cooperative->id,
                'application_id' => $application->id,
                'title' => $fev['title'],
                'evidence_type' => $fev['type'],
                'source_type' => 'UPLOAD',
                'status' => 'ACTIVE',
                'valid_from' => now()->subMonth()->format('Y-m-d'),
                'valid_to' => now()->addYear()->format('Y-m-d'),
                'uploaded_by' => $user->id,
            ]);

            EvidenceVersionModel::create([
                'id' => $verId,
                'evidence_id' => $evId,
                'version_number' => 1,
                'file_reference' => $fileRef,
                'file_name' => $fev['file'],
                'checksum' => hash('sha256', $pdfBytes),
                'mime_type' => 'application/pdf',
                'file_size' => strlen($pdfBytes),
                'uploaded_by' => $user->id,
                'uploaded_at' => now(),
                'status' => 'ACTIVE',
            ]);

            $ev->update(['current_version_id' => $verId]);
        }

        return [
            'version' => $version,
            'cooperative' => $cooperative,
            'product' => $product,
            'user' => $user,
            'application' => $application,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    public function test_seeder_executes_and_creates_published_criteria_with_100_points(): void
    {
        $this->seed(OcopSweetPalermoCriteriaSeeder::class);

        $version = CriteriaVersionModel::with('groups.criteria.indicators', 'scoringRules', 'mandatoryConditions')
            ->where('version_code', OcopSweetPalermoCriteriaSeeder::VERSION_CODE)
            ->first();

        // 1. Version assertions
        $this->assertNotNull($version);
        $this->assertEquals('PUBLISHED', $version->status);
        $this->assertEquals(OcopSweetPalermoCriteriaSeeder::VERSION_CODE, $version->version_code);
        $this->assertStringContainsString('Rau, củ, quả tươi', $version->name);

        // 2. Groups assertions: Exactly 3 groups
        $this->assertCount(3, $version->groups);
        $groupA = $version->groups->firstWhere('code', 'GA');
        $groupB = $version->groups->firstWhere('code', 'GB');
        $groupC = $version->groups->firstWhere('code', 'GC');

        $this->assertNotNull($groupA);
        $this->assertNotNull($groupB);
        $this->assertNotNull($groupC);

        // Sum max_score per group
        $scoreA = $groupA->criteria->sum(fn ($c) => $c->indicators->sum('max_score'));
        $scoreB = $groupB->criteria->sum(fn ($c) => $c->indicators->sum('max_score'));
        $scoreC = $groupC->criteria->sum(fn ($c) => $c->indicators->sum('max_score'));

        $this->assertEquals(40.0, $scoreA, 'Phần A phải có đúng 40.0 điểm');
        $this->assertEquals(25.0, $scoreB, 'Phần B phải có đúng 25.0 điểm');
        $this->assertEquals(35.0, $scoreC, 'Phần C phải có đúng 35.0 điểm');

        // Total score = 100.0
        $totalIndicatorsScore = $scoreA + $scoreB + $scoreC;
        $this->assertEquals(100.0, $totalIndicatorsScore, 'Tổng điểm cây tiêu chí phải bằng đúng 100.0 điểm');

        // 3. Exactly 11 indicators
        $allIndicators = $version->groups->flatMap(fn ($g) => $g->criteria->flatMap->indicators);
        $this->assertCount(11, $allIndicators, 'Phải có chính xác 11 chỉ tiêu đánh giá');

        // Check required codes
        $expectedCodes = [
            'TC-A.1.1', 'TC-A.2.1', 'TC-A.3.1', 'TC-A.4.1',
            'TC-B.1.1', 'TC-B.1.2', 'TC-B.2.1',
            'TC-C.1.1', 'TC-C.2.1', 'TC-C.2.2', 'TC-C.3.1',
        ];
        foreach ($expectedCodes as $code) {
            $this->assertTrue($allIndicators->contains('code', $code), "Thiếu chỉ tiêu: {$code}");
        }

        // 4. Scoring rules assertions: 11 rules with steps
        $this->assertCount(11, $version->scoringRules);
        foreach ($version->scoringRules as $rule) {
            $this->assertEquals('ACTIVE', $rule->status);
            $this->assertIsArray($rule->configuration);
            $this->assertNotEmpty($rule->configuration['steps'], "Quy tắc {$rule->rule_code} phải có các bước bậc thang điểm");
        }

        // 5. Mandatory conditions assertions: 6 conditions
        $this->assertCount(6, $version->mandatoryConditions);
        $conditionCodes = $version->mandatoryConditions->pluck('condition_code')->toArray();
        $this->assertContains('COND-VIETGAP-MANDATORY', $conditionCodes);
        $this->assertContains('COND-ENVIRONMENT-MANDATORY', $conditionCodes);
        $this->assertContains('COND-RAW-MATERIAL-MINIMUM', $conditionCodes);
        $this->assertContains('COND-PACKAGING-QR-MANDATORY', $conditionCodes);
        $this->assertContains('COND-FOOD-SAFETY-PHI', $conditionCodes);
        $this->assertContains('COND-COMPLETENESS-100', $conditionCodes);
    }

    public function test_score_suggestions_api_returns_rationales_and_predicted_stars(): void
    {
        $ctx = $this->setupTestEnvironment();

        $response = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/ocop/applications/{$ctx['application']->id}/score-suggestions");

        $response->assertStatus(200);
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('data.application_id', $ctx['application']->id);
        $response->assertJsonPath('data.criteria_version_code', OcopSweetPalermoCriteriaSeeder::VERSION_CODE);
        $response->assertJsonPath('data.predicted_star', '4_STAR');

        $suggestions = $response->json('data.suggestions');
        $this->assertIsArray($suggestions);
        $this->assertCount(11, $suggestions, 'Phải có gợi ý cho 11 chỉ tiêu');

        // Test specific indicators with HTX Tân Tiến evidence
        // TC-A.1.1
        $this->assertEquals(10.0, $suggestions['TC-A.1.1']['suggested_score']);
        $this->assertStringContainsString('Đà Lạt', $suggestions['TC-A.1.1']['reason']);
        $this->assertEquals('FARM_PLOT', $suggestions['TC-A.1.1']['auto_evidence_type']);

        // TC-A.2.1
        $this->assertEquals(5.0, $suggestions['TC-A.2.1']['suggested_score']);
        $this->assertStringContainsString('thành viên HTX', $suggestions['TC-A.2.1']['reason']);
        $this->assertEquals('MEMBER_LIST', $suggestions['TC-A.2.1']['auto_evidence_type']);

        // TC-A.3.1
        $this->assertEquals(10.0, $suggestions['TC-A.3.1']['suggested_score']);
        $this->assertStringContainsString('tấn/năm', $suggestions['TC-A.3.1']['reason']);
        $this->assertEquals('SUPPLY_CONTRACT', $suggestions['TC-A.3.1']['auto_evidence_type']);

        // TC-C.2.1
        $this->assertEquals(10.0, $suggestions['TC-C.2.1']['suggested_score']);
        $this->assertStringContainsString('VICB-2024-GAP-0128', $suggestions['TC-C.2.1']['reason']);
        $this->assertEquals('VIETGAP_CERTIFICATE', $suggestions['TC-C.2.1']['auto_evidence_type']);

        // TC-C.2.2
        $this->assertEquals(5.0, $suggestions['TC-C.2.2']['suggested_score']);
        $this->assertStringContainsString('PHI', $suggestions['TC-C.2.2']['reason']);
        $this->assertEquals('PHI_LOG', $suggestions['TC-C.2.2']['auto_evidence_type']);

        // Mandatory conditions evaluation
        $mandatoryEval = $response->json('data.mandatory_conditions_evaluation');
        $this->assertTrue($mandatoryEval['all_conditions_satisfied']);
        $this->assertTrue($mandatoryEval['vietgap_valid_for_4_star']['satisfied']);
        $this->assertTrue($mandatoryEval['environmental_commitment_for_submit']['satisfied']);
    }

    public function test_score_suggestions_standard_version_keeps_results_and_computes_max_from_version(): void
    {
        $ctx = $this->setupTestEnvironment();

        $response = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/ocop/applications/{$ctx['application']->id}/score-suggestions");

        $response->assertStatus(200);

        $data = $response->json('data');
        $suggestions = $data['suggestions'];

        // Bộ chuẩn 11 mã: tất cả đều có gợi ý tự động, điểm không âm và không vượt max_score
        $this->assertCount(11, $suggestions);
        foreach ($suggestions as $code => $sug) {
            $this->assertTrue($sug['has_auto_suggestion'], "Mã chuẩn {$code} phải có gợi ý tự động");
            $this->assertNotNull($sug['suggested_score']);
            $this->assertGreaterThanOrEqual(0.0, $sug['suggested_score']);
            $this->assertLessThanOrEqual($sug['max_score'], $sug['suggested_score']);
        }

        // max_possible_score lấy từ tổng max_score của phiên bản (bộ QĐ chuẩn = 100)
        $expectedMax = (float) IndicatorModel::whereHas(
            'criterion.group',
            fn ($q) => $q->where('criteria_version_id', $ctx['version']->id)
        )->sum('max_score');
        $this->assertEquals($expectedMax, $data['max_possible_score']);
        $this->assertEquals(100.0, $data['max_possible_score']);

        // Tổng gợi ý = tổng điểm từng chỉ tiêu
        $sum = round(array_sum(array_column($suggestions, 'suggested_score')), 1);
        $this->assertEquals($sum, $data['total_suggested_score']);
    }

    public function test_score_suggestions_new_indicator_code_returns_null_without_breaking_others(): void
    {
        $ctx = $this->setupTestEnvironment();
        $appId = $ctx['application']->id;

        $before = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/ocop/applications/{$appId}/score-suggestions");
        $before->assertStatus(200);

        // Thêm chỉ tiêu mã mới (chưa có quy tắc gợi ý) vào phiên bản của hồ sơ
        $criterion = $ctx['version']->groups()->first()->criteria()->first();
        $newIndicator = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $criterion->id,
            'code' => 'TC-X.9.9',
            'name' => 'Chỉ tiêu thử nghiệm mã mới',
            'description' => 'Chỉ tiêu mã mới chưa có quy tắc gợi ý',
            'max_score' => 5.0,
            'mandatory' => false,
            'evidence_requirement' => [],
            'display_order' => 99,
        ]);

        $after = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/ocop/applications/{$appId}/score-suggestions");
        $after->assertStatus(200);

        $suggestions = $after->json('data.suggestions');
        $this->assertCount(12, $suggestions);

        // Chỉ tiêu mới: không bịa số, không trả 0
        $new = $suggestions['TC-X.9.9'];
        $this->assertNull($new['suggested_score']);
        $this->assertFalse($new['has_auto_suggestion']);
        $this->assertEquals(5.0, $new['max_score']);
        $this->assertEquals($newIndicator->id, $new['indicator_id']);

        // max_possible_score theo phiên bản: 100 + 5
        $this->assertEquals(105.0, $after->json('data.max_possible_score'));

        // Các mã chuẩn và tổng điểm gợi ý, sao dự đoán không đổi
        $this->assertEquals($before->json('data.total_suggested_score'), $after->json('data.total_suggested_score'));
        $this->assertEquals($before->json('data.predicted_star'), $after->json('data.predicted_star'));
        $this->assertEquals(
            $before->json('data.mandatory_conditions_evaluation.all_conditions_satisfied'),
            $after->json('data.mandatory_conditions_evaluation.all_conditions_satisfied')
        );
        foreach ($before->json('data.suggestions') as $code => $sug) {
            $this->assertEquals($sug['suggested_score'], $suggestions[$code]['suggested_score'], "Điểm gợi ý {$code} bị đổi");
            $this->assertTrue($suggestions[$code]['has_auto_suggestion']);
        }
    }

    public function test_star_thresholds_constants_match_legal_values(): void
    {
        $this->assertSame(90.0, StarThresholds::FIVE_STAR_MIN);
        $this->assertSame(70.0, StarThresholds::FOUR_STAR_MIN);
        $this->assertSame(50.0, StarThresholds::THREE_STAR_MIN);
        $this->assertSame(30.0, StarThresholds::TWO_STAR_MIN);
        $this->assertSame(10.0, StarThresholds::VIETGAP_MIN_SCORE);
        $this->assertSame(6.0, StarThresholds::ENVIRONMENT_MIN_SCORE);
        $this->assertSame(5.0, StarThresholds::LOCAL_RAW_MATERIAL_MIN_SCORE);
        $this->assertSame(5.0, StarThresholds::PACKAGING_QR_MIN_SCORE);
        $this->assertSame(5.0, StarThresholds::PHI_SAFETY_MIN_SCORE);
    }

    public function test_form_01_form_02_form_03_generation_produces_valid_html_with_htx_data(): void
    {
        Storage::fake('local');
        $ctx = $this->setupTestEnvironment();
        $appId = $ctx['application']->id;

        // 1. Test Previews
        // Form 01 Preview
        $f1Resp = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/documents/preview/form-01/{$appId}");
        $f1Resp->assertStatus(200);
        $html01 = $f1Resp->json('data.html');
        $this->assertStringContainsString('PHIẾU ĐĂNG KÝ ĐÁNH GIÁ, PHÂN HẠNG SẢN PHẨM OCOP', $html01);
        $this->assertStringContainsString('Hợp tác xã Dịch vụ Nông nghiệp Tổng hợp Tân Tiến', $html01);
        $this->assertStringContainsString('Ớt chuông Sweet Palermo Đỏ Đà Lạt', $html01);
        $this->assertStringContainsString('Nguyễn Văn Tân', $html01);
        $this->assertStringContainsString('4 Sao OCOP', $html01);

        // Form 02 Preview
        $f2Resp = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/documents/preview/form-02/{$appId}");
        $f2Resp->assertStatus(200);
        $html02 = $f2Resp->json('data.html');
        $this->assertStringContainsString('BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM OCOP', $html02);
        $this->assertStringContainsString('Phần I: THÔNG TIN CHUNG', $html02);
        $this->assertStringContainsString('Phần II: KẾT QUẢ THỰC HIỆN', $html02);
        $this->assertStringContainsString('Phần III: KẾT QUẢ TỰ ĐÁNH GIÁ', $html02);
        $this->assertStringContainsString('Phần IV: KẾ HOẠCH PHÁT TRIỂN', $html02);
        $this->assertStringContainsString('BẢNG PHỤ LỤC DANH MỤC 14 TÀI LIỆU MINH CHỨNG', $html02);
        $this->assertStringContainsString('MC01', $html02);
        $this->assertStringContainsString('MC14', $html02);
        $this->assertStringContainsString('280,00 ha', $html02);

        // Form 03 Preview
        $f3Resp = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/documents/preview/form-03/{$appId}");
        $f3Resp->assertStatus(200);
        $html03 = $f3Resp->json('data.html');
        $this->assertStringContainsString('BÁO CÁO ĐÁNH GIÁ CỦA ỦY BAN NHÂN DÂN CẤP XÃ', $html03);
        $this->assertStringContainsString('UBND PHƯỜNG 12', $html03);
        $this->assertStringContainsString('1. Về nguồn nguyên liệu địa phương', $html03);
        $this->assertStringContainsString('2. Về sử dụng lao động tại chỗ', $html03);
        $this->assertStringContainsString('3. Về nguồn gốc ý tưởng sản phẩm', $html03);
        $this->assertStringContainsString('4. Về bản sắc và trí tuệ địa phương', $html03);
        $this->assertStringContainsString('4 SAO OCOP', $html03);

        // 2. Test Document Generation & SHA-256 Storage Integrity
        $gen01 = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/documents/generate/form-01/{$appId}");
        $gen01->assertStatus(201);
        $docId01 = $gen01->json('data.id');
        $checksum01 = $gen01->json('data.checksum');
        $this->assertEquals(64, strlen($checksum01));

        $doc01Model = GeneratedDocumentModel::find($docId01);
        $this->assertNotNull($doc01Model);
        $this->assertTrue(Storage::disk('local')->exists($doc01Model->file_reference));
        $fileBytes01 = Storage::disk('local')->get($doc01Model->file_reference);
        $this->assertEquals($checksum01, hash('sha256', $fileBytes01));

        // Generate Form 02
        $gen02 = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/documents/generate/form-02/{$appId}");
        $gen02->assertStatus(201);
        $docId02 = $gen02->json('data.id');
        $checksum02 = $gen02->json('data.checksum');
        $this->assertEquals(64, strlen($checksum02));

        // Generate Form 03
        $gen03 = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/documents/generate/form-03/{$appId}");
        $gen03->assertStatus(201);
        $docId03 = $gen03->json('data.id');
        $checksum03 = $gen03->json('data.checksum');
        $this->assertEquals(64, strlen($checksum03));
    }

    public function test_evidence_auto_extraction_sha256_integrity_and_versioning(): void
    {
        Storage::fake('local');
        $ctx = $this->setupTestEnvironment();
        $appId = $ctx['application']->id;

        // 1. Single extraction: FARM_PLOT
        $response = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$appId}/extract-evidence", [
                'extraction_type' => 'FARM_PLOT',
            ]);

        $response->assertStatus(201);
        $response->assertJsonPath('success', true);
        $evidenceId = $response->json('data.id');
        $checksum = $response->json('data.current_version.checksum');
        $versionNum = $response->json('data.current_version.version_number');

        $this->assertEquals(1, $versionNum);
        $this->assertEquals(64, strlen($checksum));

        // Verify SHA-256 integrity on storage disk
        $evidence = EvidenceModel::with('currentVersion', 'indicators')->find($evidenceId);
        $this->assertNotNull($evidence);
        $this->assertEquals('AUTO_EXTRACTED', $evidence->source_type);
        $this->assertTrue(Storage::disk('local')->exists($evidence->currentVersion->file_reference));

        $storedBytes = Storage::disk('local')->get($evidence->currentVersion->file_reference);
        $this->assertEquals($checksum, hash('sha256', $storedBytes));

        // Verify auto-linked to indicator TC-A.1.1
        $this->assertTrue($evidence->indicators->contains('code', 'TC-A.1.1'));

        // 2. Re-extract to test non-destructive versioning (v1 -> v2)
        $reExtractResp = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$appId}/extract-evidence", [
                'extraction_type' => 'FARM_PLOT',
            ]);

        $reExtractResp->assertStatus(201);
        $newVersionNum = $reExtractResp->json('data.current_version.version_number');
        $this->assertEquals(2, $newVersionNum, 'Phiên bản mới phải tự động tăng lên v2');

        $evidenceReloaded = EvidenceModel::with('versions')->find($evidenceId);
        $this->assertCount(2, $evidenceReloaded->versions, 'Cả hai phiên bản v1 và v2 phải được bảo toàn');
        $this->assertNotNull($evidenceReloaded->versions->firstWhere('version_number', 2)->replacement_reason);

        // 3. Batch extraction: ALL
        $batchResp = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$appId}/extract-evidence", [
                'extraction_type' => 'ALL',
            ]);

        $batchResp->assertStatus(201);
        $this->assertNotNull($batchResp->json('data.farm_plot'));
        $this->assertNotNull($batchResp->json('data.member_list'));
        $this->assertNotNull($batchResp->json('data.phi_journal'));

        // Verify that member_list and phi_journal are linked to their respective indicators
        $memberEvid = EvidenceModel::with('indicators')->find($batchResp->json('data.member_list.id'));
        $phiEvid = EvidenceModel::with('indicators')->find($batchResp->json('data.phi_journal.id'));

        $this->assertTrue($memberEvid->indicators->contains('code', 'TC-A.2.1'));
        $this->assertTrue($phiEvid->indicators->contains('code', 'TC-C.2.2'));
    }

    public function test_end_to_end_ocop_dossier_lifecycle_with_sweet_palermo(): void
    {
        Storage::fake('local');
        $ctx = $this->setupTestEnvironment();
        $appId = $ctx['application']->id;

        // 1. Get Score Suggestions
        $sugResp = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/ocop/applications/{$appId}/score-suggestions");
        $sugResp->assertStatus(200);
        $suggestions = $sugResp->json('data.suggestions');

        // 2. Farmer applies suggested scores into Self Assessments
        foreach ($suggestions as $indCode => $sug) {
            $saveResp = $this->withHeaders($ctx['headers'])
                ->postJson("/api/v1/ocop/applications/{$appId}/self-assessments", [
                    'indicator_id' => $sug['indicator_id'],
                    'score' => $sug['suggested_score'],
                    'explanation' => 'Chủ thể thống nhất áp dụng điểm gợi ý từ hệ thống: '.$sug['reason'],
                ]);
            $saveResp->assertStatus(201);
        }

        // 3. Auto-extract all required internal evidences
        $extResp = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$appId}/extract-evidence", [
                'extraction_type' => 'ALL',
            ]);
        $extResp->assertStatus(201);

        // 4. Check OCOP Readiness Report
        $readinessResp = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/reports/ocop-readiness/{$appId}");
        $readinessResp->assertStatus(200);
        $this->assertEquals(100.0, $readinessResp->json('data.metrics.self_assessment_completion_rate'));
        $this->assertTrue($readinessResp->json('data.checklist.self_assessment_min_threshold_met'));

        // 5. Generate Official Forms 01, 02, 03
        $this->withHeaders($ctx['headers'])->postJson("/api/v1/documents/generate/form-01/{$appId}")->assertStatus(201);
        $this->withHeaders($ctx['headers'])->postJson("/api/v1/documents/generate/form-02/{$appId}")->assertStatus(201);
        $this->withHeaders($ctx['headers'])->postJson("/api/v1/documents/generate/form-03/{$appId}")->assertStatus(201);

        // 5.5 Complete mandatory Group A checklist items before submit
        $checklistItems = [];
        foreach (OcopReadinessService::CHECKLIST_DEFINITIONS as $item) {
            if ($item['group'] === 'A') {
                $checklistItems[$item['code']] = ['status' => 'COMPLETED'];
            }
        }
        $this->withHeaders($ctx['headers'])
            ->patchJson("/api/v1/ocop/applications/{$appId}/checklist", ['items' => $checklistItems])
            ->assertStatus(200);

        // 6. Submit Application
        $submitResp = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$appId}/submit");
        $submitResp->assertStatus(200);
        $submitResp->assertJsonPath('data.status', 'SUBMITTED');

        // Verify Dossier is Read-Only Locked
        $attemptEdit = $this->withHeaders($ctx['headers'])
            ->patchJson("/api/v1/ocop/applications/{$appId}", ['application_type' => 'UPGRADE']);
        $attemptEdit->assertStatus(400);
        $attemptEdit->assertJsonPath('error.code', 'DOSSIER_READ_ONLY_LOCKED');
    }
}
