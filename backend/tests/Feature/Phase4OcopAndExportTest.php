<?php

namespace Tests\Feature;

use App\Shared\Infrastructure\Export\OpenXmlSpreadsheetService;
use Database\Seeders\OcopCriteria2025Qd1489Seeder;
use Database\Seeders\OcopSweetPalermoCriteriaSeeder;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ChartOfAccountModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\SelfAssessmentModel;
use Modules\Ocop\Dossier\Presentation\Http\Resources\OcopApplicationResource;
use Modules\Ocop\Evaluation\Domain\Entities\ProposedClassification;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\FinalDecisionModel;
use Modules\Ocop\Evaluation\Presentation\Http\Resources\FinalDecisionResource;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;
use ZipArchive;

class Phase4OcopAndExportTest extends TestCase
{
    private function createCoopUser(string $coopCodePrefix, string $legalName, string $taxCode): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $coopCodePrefix.'_'.strtoupper(Str::random(4)),
            'legal_name' => $legalName,
            'display_name' => $legalName,
            'legal_information' => [
                'tax_code' => $taxCode,
                'representative_name' => 'Trần Minh Quang',
                'representative_title' => 'Chủ tịch HĐQT kiêm Giám đốc',
                'license_no' => "{$taxCode} do Sở KH&ĐT Lâm Đồng cấp",
            ],
            'contact_information' => [
                'address' => 'Thôn 4, Xã Xuân Trường, TP Đà Lạt, Lâm Đồng',
                'phone' => '02633889900',
                'email' => strtolower($coopCodePrefix).'@example.vn',
            ],
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['code' => 'HTX_OWNER'],
            ['id' => (string) Str::uuid(), 'name' => 'Chủ tịch / Giám đốc HTX']
        );

        $permCodes = [
            'OCOP_CRITERIA.READ',
            'OCOP_APPLICATION.READ',
            'OCOP_APPLICATION.CREATE',
            'OCOP_APPLICATION.UPDATE',
            'OCOP_APPLICATION.SUBMIT',
            'OCOP_EVIDENCE.READ',
            'OCOP_EVIDENCE.CREATE',
            'OCOP_EVIDENCE.UPLOAD',
            'OCOP_EVIDENCE.DOWNLOAD',
            'OCOP_EVIDENCE.MANAGE',
            'REPORT.READ',
            'REPORT.EXPORT',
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
            'cooperative_id' => $coop->id,
            'username' => 'owner_'.Str::random(6),
            'email' => 'owner_'.Str::random(6).'@htx-test.vn',
            'password' => Hash::make('Secret@123'),
            'full_name' => 'Trần Minh Quang',
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);
        $token = $user->createToken('phase4_test')->plainTextToken;

        return [
            'coop' => $coop,
            'user' => $user,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    public function test_qd1489_seeder_and_two_tier_council_levels(): void
    {
        $this->seed(OcopSweetPalermoCriteriaSeeder::class);
        $this->seed(OcopCriteria2025Qd1489Seeder::class);

        $v2023 = CriteriaVersionModel::where('version_code', OcopSweetPalermoCriteriaSeeder::VERSION_CODE)->first();
        $v2025 = CriteriaVersionModel::with('groups.criteria.indicators')
            ->where('version_code', OcopCriteria2025Qd1489Seeder::VERSION_CODE)
            ->first();

        $this->assertNotNull($v2023);
        $this->assertNotNull($v2025);
        $this->assertSame('PUBLISHED', $v2025->status);
        $this->assertSame('2025-07-06', $v2025->effective_from->format('Y-m-d'));
        $this->assertSame('2025-07-05', $v2023->effective_to->format('Y-m-d'));

        $groupMax = [];
        foreach ($v2025->groups as $g) {
            $sum = 0.0;
            foreach ($g->criteria as $c) {
                $sum += (float) $c->indicators->sum('max_score');
            }
            $groupMax[$g->code] = $sum;
        }
        $this->assertEquals(['GA' => 40.0, 'GB' => 25.0, 'GC' => 35.0], $groupMax);

        $ctx = $this->createCoopUser('HTX_COUNCIL', 'HTX Kiểm Thử Hội Đồng', '5800999888');

        $resp = $this->withHeaders($ctx['headers'])->getJson('/api/v1/ocop/council-levels');
        $resp->assertStatus(200);
        $codes = collect($resp->json('data'))->pluck('code')->all();

        $this->assertContains('PROVINCE', $codes);
        $this->assertContains('CENTRAL', $codes);
        $this->assertNotContains('DISTRICT', $codes);
    }

    public function test_star_thresholds_and_resources_qd1489(): void
    {
        $this->assertSame('UNRATED', ProposedClassification::calculateRawClassification(0.0));
        $this->assertSame('1_STAR', ProposedClassification::calculateRawClassification(29.9));
        $this->assertSame('2_STAR', ProposedClassification::calculateRawClassification(30.0));
        $this->assertSame('2_STAR', ProposedClassification::calculateRawClassification(49.9));
        $this->assertSame('3_STAR', ProposedClassification::calculateRawClassification(50.0));
        $this->assertSame('3_STAR', ProposedClassification::calculateRawClassification(69.9));
        $this->assertSame('4_STAR', ProposedClassification::calculateRawClassification(70.0));
        $this->assertSame('4_STAR', ProposedClassification::calculateRawClassification(89.9));
        $this->assertSame('5_STAR', ProposedClassification::calculateRawClassification(90.0));

        $decision = new FinalDecisionModel([
            'id' => (string) Str::uuid(),
            'application_id' => (string) Str::uuid(),
            'decision_number' => 'QĐ-2026-001',
            'decision_date' => '2026-07-06',
            'final_classification' => '4_STAR',
            'status' => 'ISSUED',
        ]);
        $decisionData = (new FinalDecisionResource($decision))->toArray(request());
        $this->assertSame(4, $decisionData['star_rating']);
        $this->assertSame('PROVINCIAL', $decisionData['council_level']);

        $app = new OcopApplicationModel([
            'id' => (string) Str::uuid(),
            'cooperative_id' => (string) Str::uuid(),
            'product_id' => (string) Str::uuid(),
            'criteria_version_id' => (string) Str::uuid(),
            'application_number' => 'HS-RES-01',
            'status' => 'SUBMITTED',
            'target_star' => 3,
        ]);
        $app->setRelation('finalDecision', new FinalDecisionModel([
            'id' => (string) Str::uuid(),
            'application_id' => $app->id,
            'decision_number' => 'QĐ-2026-002',
            'decision_date' => '2026-07-06',
            'final_classification' => 'THREE_STAR',
            'status' => 'ISSUED',
        ]));
        $appData = (new OcopApplicationResource($app))->toArray(request());
        $this->assertSame(3, $appData['star_rating']);
        $this->assertSame(3, $appData['target_star']);
        $this->assertSame('PROVINCE', $appData['eval_level']);
        $this->assertSame('QĐ-2026-002', $appData['decision_number']);
        $this->assertArrayNotHasKey('product_name', $appData);
    }

    public function test_score_suggestion_does_not_silent_mock_for_blank_cooperative(): void
    {
        $this->seed(OcopCriteria2025Qd1489Seeder::class);
        $version = CriteriaVersionModel::where('version_code', OcopCriteria2025Qd1489Seeder::VERSION_CODE)->firstOrFail();

        $ctx = $this->createCoopUser('HTX_BLANK', 'HTX Đồng Nai Mới', '3601122334');
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'product_code' => 'SP-TRANG-01',
            'product_name' => 'Bưởi Da Xanh Đồng Nai',
            'category' => 'FRESH_AGRICULTURE',
            'status' => 'ACTIVE',
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-BLANK-001',
            'application_type' => 'NEW',
            'status' => 'DRAFT',
        ]);

        $resp = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/ocop/applications/{$app->id}/score-suggestions");

        $resp->assertStatus(200);
        $this->assertEquals(0.0, $resp->json('data.total_suggested_score'));
        $this->assertSame('UNRATED', $resp->json('data.predicted_star'));
        $rawJson = $resp->getContent();
        $this->assertStringNotContainsString('Sweet Palermo', $rawJson);
        $this->assertStringNotContainsString('Tân Tiến', $rawJson);
        $this->assertStringNotContainsString('TT 02/2024', $rawJson);
        $this->assertStringNotContainsString('280 ha', $rawJson);
    }

    public function test_mc10_accounting_and_mc06_barcode_qr_auto_extraction_and_tenant_isolation(): void
    {
        Storage::fake('local');
        $this->seed(OcopCriteria2025Qd1489Seeder::class);
        $version = CriteriaVersionModel::where('version_code', OcopCriteria2025Qd1489Seeder::VERSION_CODE)->firstOrFail();

        $ctxA = $this->createCoopUser('HTX_A_EXT', 'HTX Nông Sản Lâm Viên A', '5801112223');
        $ctxB = $this->createCoopUser('HTX_B_EXT', 'HTX Khác B', '5804445556');

        // Seed minimal TT 71/2024 ledger + cashbook for Coop A
        ChartOfAccountModel::firstOrCreate(
            ['cooperative_id' => null, 'account_code' => '111'],
            ['id' => (string) Str::uuid(), 'account_name' => 'Tiền mặt', 'account_type' => 'ASSET', 'normal_balance' => 'DEBIT']
        );
        ChartOfAccountModel::firstOrCreate(
            ['cooperative_id' => null, 'account_code' => '511'],
            ['id' => (string) Str::uuid(), 'account_name' => 'Doanh thu bán hàng', 'account_type' => 'REVENUE', 'normal_balance' => 'CREDIT']
        );
        $je = JournalEntryModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctxA['coop']->id,
            'entry_number' => 'JE-2026-0001',
            'posting_date' => now()->format('Y-m-d'),
            'source_type' => 'CASH_TRANSACTION',
            'description' => 'Thu tiền bán bơ sáp Lâm Viên',
            'status' => 'POSTED',
            'created_by' => $ctxA['user']->id,
            'posted_by' => $ctxA['user']->id,
        ]);
        JournalLineModel::create([
            'journal_entry_id' => $je->id,
            'account_code' => '111',
            'debit_amount' => 15000000.00,
            'credit_amount' => 0.00,
            'partner_scope' => 'INTERNAL_MEMBER',
        ]);
        JournalLineModel::create([
            'journal_entry_id' => $je->id,
            'account_code' => '511',
            'debit_amount' => 0.00,
            'credit_amount' => 15000000.00,
            'partner_scope' => 'INTERNAL_MEMBER',
        ]);
        CashTransactionModel::create([
            'cooperative_id' => $ctxA['coop']->id,
            'voucher_number' => 'PT-2026-001',
            'transaction_type' => 'INCOME',
            'fund_channel' => 'CASH_111',
            'counterparty_scope' => 'INTERNAL_MEMBER',
            'amount' => 15000000.00,
            'transaction_date' => now()->format('Y-m-d'),
            'category' => 'REVENUE',
            'description' => 'Thu bán nông sản thành viên',
            'status' => 'APPROVED',
            'created_by' => $ctxA['user']->id,
            'approved_by' => $ctxA['user']->id,
        ]);

        // Seed Product + Lot for MC_06_BARCODE_QR
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctxA['coop']->id,
            'product_code' => 'SP-LV-BO-01',
            'product_name' => 'Bơ Sáp 034 Lâm Viên',
            'category' => 'FRESH_AGRICULTURE',
            'gtin_barcode' => '8938509988999',
            'standard_applied' => 'TCCS 02:2025/HTXLV',
            'status' => 'ACTIVE',
        ]);
        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctxA['coop']->id,
            'unit_code' => 'PU-LV-01',
            'name' => 'Vùng trồng Bơ Xuân Trường',
            'crop' => 'Bơ Sáp 034',
            'area' => 45.5,
            'location' => ['province' => 'Lâm Đồng', 'ward' => 'Xuân Trường'],
            'status' => 'ACTIVE',
        ]);
        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'THUA-LV-01',
            'area' => 45.5,
            'status' => 'ACTIVE',
        ]);
        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Hè Thu 2026',
            'crop' => 'Bơ Sáp 034',
            'start_date' => now()->subMonths(2)->format('Y-m-d'),
            'expected_end_date' => now()->addMonths(2)->format('Y-m-d'),
            'status' => 'ACTIVE',
        ]);
        $harvest = HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'harvest_date' => now()->subDay()->format('Y-m-d'),
            'quantity' => 3200.0,
            'unit' => 'KG',
        ]);
        $lot = LotModel::create([
            'id' => (string) Str::uuid(),
            'lot_code' => 'LOT-LV-2026-009',
            'harvest_id' => $harvest->id,
            'quantity' => 3200.0,
            'unit' => 'KG',
            'status' => 'ACTIVE',
        ]);
        $lot->products()->attach($product->id);

        $appA = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctxA['coop']->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-LV-2026-01',
            'application_type' => 'NEW',
            'status' => 'DRAFT',
        ]);

        // Extract MC_10_ACCOUNTING
        $ext10 = $this->withHeaders($ctxA['headers'])
            ->postJson("/api/v1/ocop/applications/{$appA->id}/extract-evidence", [
                'extraction_type' => 'MC_10_ACCOUNTING',
            ]);
        $ext10->assertStatus(201);
        $ev10 = EvidenceModel::with('currentVersion')->findOrFail($ext10->json('data.id'));
        $this->assertSame(64, strlen((string) $ev10->currentVersion?->checksum));
        $this->assertTrue(Storage::disk('local')->exists((string) $ev10->currentVersion?->file_reference));

        // Extract MC_06_BARCODE_QR
        $ext06 = $this->withHeaders($ctxA['headers'])
            ->postJson("/api/v1/ocop/applications/{$appA->id}/extract-evidence", [
                'extraction_type' => 'MC_06_BARCODE_QR',
            ]);
        $ext06->assertStatus(201);
        $ev06 = EvidenceModel::with('currentVersion')->findOrFail($ext06->json('data.id'));
        $this->assertSame(64, strlen((string) $ev06->currentVersion?->checksum));
        $this->assertTrue(Storage::disk('local')->exists((string) $ev06->currentVersion?->file_reference));

        // Cross-tenant extraction pen-test (Coop B cannot extract Coop A)
        $this->app['auth']->forgetGuards();
        $crossExt = $this->withHeaders($ctxB['headers'])
            ->postJson("/api/v1/ocop/applications/{$appA->id}/extract-evidence", [
                'extraction_type' => 'MC_10_ACCOUNTING',
            ]);
        $this->assertContains($crossExt->status(), [403, 404]);
    }

    public function test_readiness_blocks_missing_physical_file_and_incomplete_group_a_then_passes(): void
    {
        Storage::fake('local');
        $this->seed(OcopCriteria2025Qd1489Seeder::class);
        $version = CriteriaVersionModel::with('groups.criteria.indicators')
            ->where('version_code', OcopCriteria2025Qd1489Seeder::VERSION_CODE)
            ->firstOrFail();

        $ctx = $this->createCoopUser('HTX_GATE', 'HTX Kiểm Soát Nộp Hồ Sơ', '5807778889');
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'product_code' => 'SP-GATE-01',
            'product_name' => 'Cà Phê Arabica Cầu Đất',
            'category' => 'BEVERAGE',
            'status' => 'ACTIVE',
        ]);
        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-GATE-001',
            'application_type' => 'NEW',
            'status' => 'DRAFT',
        ]);

        // Fill 100% self assessments above threshold (>= 50)
        foreach ($version->groups as $g) {
            foreach ($g->criteria as $c) {
                foreach ($c->indicators as $ind) {
                    SelfAssessmentModel::create([
                        'id' => (string) Str::uuid(),
                        'application_id' => $app->id,
                        'indicator_id' => $ind->id,
                        'score' => (float) $ind->max_score,
                        'status' => 'COMPLETED',
                    ]);
                }
            }
        }

        // Attach an evidence whose physical file does NOT exist
        $ev = EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'application_id' => $app->id,
            'title' => 'Giấy CN ĐK HTX (thiếu file)',
            'evidence_type' => 'MC_01_BUSINESS_REG',
            'source_type' => 'UPLOAD',
            'status' => 'ACTIVE',
            'uploaded_by' => $ctx['user']->id,
        ]);
        $missingPath = "evidences/{$ctx['coop']->id}/{$app->id}/missing_reg.pdf";
        $ver = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $ev->id,
            'version_number' => 1,
            'file_reference' => $missingPath,
            'file_name' => 'missing_reg.pdf',
            'checksum' => str_repeat('a', 64),
            'mime_type' => 'application/pdf',
            'file_size' => 1024,
            'uploaded_by' => $ctx['user']->id,
            'uploaded_at' => now(),
            'status' => 'ACTIVE',
        ]);
        $ev->update(['current_version_id' => $ver->id]);

        // Gate 1: missing file + Group A incomplete must block /submit
        $readiness1 = app(OcopReadinessService::class)->evaluate($app->fresh());
        $this->assertSame(1, $readiness1['evidences']['missing_file_count']);
        $this->assertFalse($readiness1['is_ready_for_submission']);

        $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$app->id}/submit")
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'DOSSIER_SUBMISSION_BLOCKED');

        // Put physical file on disk AND complete Group A checklist
        Storage::disk('local')->put($missingPath, "%PDF-1.4\n% Valid Reg\n");
        $checklistItems = [];
        foreach (OcopReadinessService::CHECKLIST_DEFINITIONS as $item) {
            if ($item['group'] === 'A') {
                $checklistItems[$item['code']] = ['status' => 'COMPLETED'];
            }
        }
        $this->withHeaders($ctx['headers'])
            ->patchJson("/api/v1/ocop/applications/{$app->id}/checklist", ['items' => $checklistItems])
            ->assertStatus(200);

        $readiness2 = app(OcopReadinessService::class)->evaluate($app->fresh());
        $this->assertSame(0, $readiness2['evidences']['missing_file_count']);
        $this->assertTrue($readiness2['is_ready_for_submission']);

        $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$app->id}/submit")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'SUBMITTED');
    }

    public function test_bieu_01_02_03_exports_distinct_live_db_and_xlsx_formula_sanitization(): void
    {
        Storage::fake('local');
        $this->seed(OcopCriteria2025Qd1489Seeder::class);
        $version = CriteriaVersionModel::where('version_code', OcopCriteria2025Qd1489Seeder::VERSION_CODE)->firstOrFail();

        $ctx = $this->createCoopUser('HTX_DOC', 'HTX Lâm Viên Thực Nghiệm', '5803339991');
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'product_code' => 'SP-DOC-01',
            'product_name' => 'Dâu Tây New Zealand Lâm Viên',
            'category' => 'FRESH_AGRICULTURE',
            'gtin_barcode' => '8938509777001',
            'status' => 'ACTIVE',
        ]);
        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'unit_code' => 'PU-DOC-01',
            'name' => 'Nhà kính Dâu Tây Xuân Thọ',
            'crop' => 'Dâu Tây',
            'area' => 12.75,
            'location' => ['province' => 'Lâm Đồng', 'ward' => 'Xuân Thọ'],
            'status' => 'ACTIVE',
        ]);
        FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'THUA-DOC-01',
            'area' => 12.75,
            'status' => 'ACTIVE',
        ]);
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'member_code' => 'XV-DOC-01',
            'identity_information' => ['full_name' => 'Nguyễn Văn Bình', 'address' => 'Xuân Thọ, Đà Lạt'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-DOC-2026-99',
            'application_type' => 'NEW',
            'status' => 'DRAFT',
        ]);

        // Verify live HTML previews (no fake numbers/hashes/District labels)
        $p1 = $this->withHeaders($ctx['headers'])->getJson("/api/v1/documents/preview/form-01/{$app->id}")->assertStatus(200);
        $p2 = $this->withHeaders($ctx['headers'])->getJson("/api/v1/documents/preview/form-02/{$app->id}")->assertStatus(200);
        $p3 = $this->withHeaders($ctx['headers'])->getJson("/api/v1/documents/preview/form-03/{$app->id}")->assertStatus(200);

        $html1 = (string) $p1->json('data.html');
        $html2 = (string) $p2->json('data.html');
        $html3 = (string) $p3->json('data.html');

        $this->assertStringContainsString('HTX Lâm Viên Thực Nghiệm', $html1);
        $this->assertStringContainsString('12,75 ha', $html2);
        $this->assertStringContainsString('1489/QĐ-TTg', $html3);
        foreach ([$html1, $html2, $html3] as $html) {
            $this->assertStringNotContainsString('a3f89b', $html);
            $this->assertStringNotContainsString('280 ha', $html);
            $this->assertStringNotContainsString('4.720 tấn', $html);
            $this->assertStringNotContainsString('Lê Văn Minh', $html);
            $this->assertStringNotContainsString('UBND Thành phố Đà Lạt', $html);
        }

        // Verify distinct DOCX exports for FORM_01 vs FORM_03
        $docx1 = $this->withHeaders($ctx['headers'])
            ->get("/api/v1/ocop/applications/{$app->id}/documents/export?type=FORM_01&format=docx")
            ->assertStatus(200);
        $docx3 = $this->withHeaders($ctx['headers'])
            ->get("/api/v1/ocop/applications/{$app->id}/documents/export?type=FORM_03&format=docx")
            ->assertStatus(200);

        $extractWordXml = function (string $bytes): string {
            $tmp = tempnam(sys_get_temp_dir(), 'dox_');
            file_put_contents($tmp, $bytes);
            $zip = new ZipArchive;
            $this->assertTrue($zip->open($tmp) === true);
            $xml = (string) $zip->getFromName('word/document.xml');
            $zip->close();
            @unlink($tmp);

            return $xml;
        };

        $xml1 = $extractWordXml($docx1->getContent());
        $xml3 = $extractWordXml($docx3->getContent());
        $this->assertNotEmpty($xml1);
        $this->assertNotEmpty($xml3);
        $this->assertNotSame($xml1, $xml3);
        $this->assertStringContainsString('PHIẾU ĐĂNG KÝ', $xml1);
        $this->assertStringContainsString('BÁO CÁO ĐÁNH GIÁ', $xml3);

        // Verify OpenXmlSpreadsheetService formula injection sanitization
        $xlsxPath = app(OpenXmlSpreadsheetService::class)->generateXlsx(
            'BaoCaoTest',
            ['Mã', 'Giá trị'],
            [
                ['R1', '=SUM(A1:A5)'],
                ['R2', '+CMD|calc'],
                ['R3', '-1+1'],
                ['R4', '@SUM(1,1)'],
            ]
        );
        $xlsxZip = new ZipArchive;
        $this->assertTrue($xlsxZip->open($xlsxPath) === true);
        $sharedStrings = (string) $xlsxZip->getFromName('xl/sharedStrings.xml');
        $xlsxZip->close();
        @unlink($xlsxPath);

        $this->assertStringContainsString('&apos;=SUM(A1:A5)', $sharedStrings);
        $this->assertStringContainsString('&apos;+CMD|calc', $sharedStrings);
        $this->assertStringContainsString('&apos;-1+1', $sharedStrings);
        $this->assertStringContainsString('&apos;@SUM(1,1)', $sharedStrings);
    }
}
