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
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class OcopEvidenceExtractionIntegrityTest extends TestCase
{
    private function createContext(string $suffix = 'INT'): array
    {
        $version = CriteriaVersionModel::where('version_code', OcopSweetPalermoCriteriaSeeder::VERSION_CODE)->first();
        if (!$version) {
            $this->seed(OcopSweetPalermoCriteriaSeeder::class);
            $version = CriteriaVersionModel::where('version_code', OcopSweetPalermoCriteriaSeeder::VERSION_CODE)->first();
        }

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => "HTX-{$suffix}-".Str::random(4),
            'legal_name' => "Hợp tác xã Kiểm Chứng {$suffix}",
            'contact_information' => [
                'province' => 'Lâm Đồng',
                'district' => 'Lâm Hà',
                'address' => 'Thôn 1, Xã Tân Hà, Huyện Lâm Hà, Tỉnh Lâm Đồng',
            ],
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['name' => 'HTX_OWNER'],
            ['id' => (string) Str::uuid(), 'code' => 'HTX_OWNER', 'display_name' => 'Chủ nhiệm HTX', 'description' => 'Owner']
        );

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => "usr_{$suffix}_".Str::random(4),
            'email' => "usr_{$suffix}_".Str::random(4).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => "Cán bộ {$suffix}",
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);
        $token = $user->createToken('test_token')->plainTextToken;

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => "PRD-{$suffix}-".Str::random(4),
            'product_name' => 'Ớt chuông Sweet Palermo Đỏ',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => "HS-{$suffix}-".Str::random(5),
            'application_type' => 'NEW',
            'status' => 'DRAFT',
        ]);

        return [
            'coop' => $coop,
            'user' => $user,
            'product' => $product,
            'app' => $app,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    public function test_submitted_dossier_blocks_extraction_with_409(): void
    {
        Storage::fake('local');
        $ctx = $this->createContext('LOCK');
        $ctx['app']->update(['status' => 'SUBMITTED', 'submitted_at' => now()]);

        $res = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/extract-evidence", [
                'extraction_type' => 'MEMBER_LIST',
            ]);

        $res->assertStatus(409);
        $res->assertJsonPath('error.code', 'DOSSIER_READ_ONLY_LOCKED');
    }

    public function test_member_list_excludes_terminated_and_missing_addresses_from_local_ratio_and_keeps_all_rows(): void
    {
        Storage::fake('local');
        $ctx = $this->createContext('MEM');

        // 3 local ACTIVE
        for ($i = 1; $i <= 3; $i++) {
            MemberModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $ctx['coop']->id,
                'member_code' => "TV-LOC-{$i}",
                'identity_information' => [
                    'full_name' => "Thành viên Địa phương {$i}",
                    'citizen_id' => "06800000000{$i}",
                    'district' => 'Huyện Lâm Hà',
                    'province' => 'Tỉnh Lâm Đồng',
                ],
                'member_type' => 'OFFICIAL',
                'status' => 'ACTIVE',
            ]);
        }

        // 1 non-local ACTIVE
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'member_code' => 'TV-EXT-1',
            'identity_information' => [
                'full_name' => 'Thành viên Ngoại tỉnh',
                'citizen_id' => '079000000001',
                'district' => 'Quận 1',
                'province' => 'TP. Hồ Chí Minh',
            ],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);

        // 1 ACTIVE missing address -> must NOT be counted as local!
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'member_code' => 'TV-MISS-1',
            'identity_information' => [
                'full_name' => 'Thành viên Thiếu Địa Chỉ',
            ],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);

        // 1 TERMINATED local -> must be excluded completely
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'member_code' => 'TV-TERM-1',
            'identity_information' => [
                'full_name' => 'Thành viên Đã Nghỉ',
                'district' => 'Huyện Lâm Hà',
                'province' => 'Tỉnh Lâm Đồng',
            ],
            'member_type' => 'OFFICIAL',
            'status' => 'TERMINATED',
        ]);

        $res = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/extract-evidence", [
                'extraction_type' => 'MEMBER_LIST',
            ]);

        $res->assertStatus(201);
        $snapshot = $res->json('data.current_version.extracted_snapshot');
        $this->assertNotNull($snapshot);
        $this->assertEquals(5, $snapshot['summary']['total']);
        $this->assertEquals(3, $snapshot['summary']['local_count']);
        $this->assertEquals(1, $snapshot['summary']['non_local_count']);
        $this->assertEquals(1, $snapshot['summary']['missing_address_count']);
        $this->assertEquals(60.0, $snapshot['summary']['local_ratio']);
        $this->assertCount(5, $snapshot['rows']);

        // Ensure long list (> 25 rows) is never truncated
        for ($j = 1; $j <= 22; $j++) {
            MemberModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $ctx['coop']->id,
                'member_code' => sprintf('TV-LONG-%02d', $j),
                'identity_information' => [
                    'full_name' => "Xã viên Bổ sung {$j}",
                    'district' => 'Lâm Hà',
                    'province' => 'Lâm Đồng',
                ],
                'member_type' => 'OFFICIAL',
                'status' => 'ACTIVE',
            ]);
        }

        $res2 = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/extract-evidence", [
                'extraction_type' => 'MEMBER_LIST',
            ]);
        $res2->assertStatus(201);
        $this->assertEquals(2, $res2->json('data.current_version.version_number'));
        $this->assertCount(27, $res2->json('data.current_version.extracted_snapshot.rows'));

        $storedFile = Storage::disk('local')->get(
            EvidenceVersionModel::find($res2->json('data.current_version.id'))->file_reference
        );
        $this->assertStringStartsWith('%PDF-', $storedFile);
        $this->assertEquals(
            $res2->json('data.current_version.checksum'),
            hash('sha256', $storedFile)
        );
    }

    public function test_phi_journal_separates_past_season_and_current_season_and_detects_real_violations(): void
    {
        Storage::fake('local');
        $ctx = $this->createContext('PHI');

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctx['coop']->id,
            'unit_code' => 'PUC-PHI-01',
            'name' => 'Vùng Nhà Kính Ớt Chuông',
            'crop' => 'Ớt chuông Sweet Palermo Đỏ',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);

        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-PHI-01',
            'area' => 2.0,
            'status' => 'ACTIVE',
            'max_yield_rate_per_sqm' => 5.0,
        ]);

        // Mùa vụ quá khứ (2025): 1 VERIFIED + 1 REJECTED (không vi phạm)
        $pastSeason = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Hè Thu 2025',
            'crop' => 'Ớt chuông Sweet Palermo Đỏ',
            'start_date' => '2025-05-01',
            'expected_end_date' => '2025-08-30',
            'status' => 'COMPLETED',
        ]);

        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $pastSeason->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2025-06-01',
            'description' => 'Phun sinh học vụ 2025',
            'phi_days' => 5,
            'status' => 'VERIFIED',
            'performed_by' => $ctx['user']->id,
        ]);

        FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $pastSeason->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2025-06-10',
            'description' => 'Nhật ký sai bị từ chối vụ 2025',
            'phi_days' => 7,
            'status' => 'REJECTED',
            'performed_by' => $ctx['user']->id,
        ]);

        // Mùa vụ hiện tại (2026): 1 log phun PHI 10 ngày + 1 thu hoạch non ngày cách ly (vi phạm!)
        $currentSeason = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Thu Đông 2026',
            'crop' => 'Ớt chuông Sweet Palermo Đỏ',
            'start_date' => '2026-11-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'ACTIVE',
        ]);

        $badSprayLog = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $currentSeason->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => '2026-12-01',
            'description' => 'Phun thuốc vụ 2026',
            'phi_days' => 10,
            'status' => 'VERIFIED',
            'performed_by' => $ctx['user']->id,
        ]);

        PhiCalculationModel::create([
            'id' => (string) Str::uuid(),
            'farming_log_id' => $badSprayLog->id,
            'material_id' => null,
            'application_date' => '2026-12-01',
            'configured_phi_days' => 10,
            'safety_date' => '2026-12-11',
            'status' => 'ACTIVE',
        ]);

        HarvestModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $currentSeason->id,
            'plot_id' => $plot->id,
            'harvest_date' => '2026-12-03', // Trước ngày an toàn 2026-12-11!
            'quantity' => 500,
            'unit' => 'Kg',
        ]);

        // 1. Trích xuất theo mùa vụ quá khứ (2025)
        $resPast = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/extract-evidence", [
                'extraction_type' => 'PHI_JOURNAL',
                'crop_season_id' => $pastSeason->id,
            ]);

        $resPast->assertStatus(201);
        $v1Id = $resPast->json('data.current_version.id');
        $pastSnap = $resPast->json('data.current_version.extracted_snapshot');
        $this->assertEquals($pastSeason->id, $pastSnap['scope']['crop_season_id']);
        $this->assertEquals(1, $pastSnap['summary']['total_valid_logs']);
        $this->assertEquals(1, $pastSnap['summary']['rejected_excluded_count']);
        $this->assertEquals(0, $pastSnap['summary']['phi_violation_harvests_count']);
        $this->assertEquals('COMPLIANT', $pastSnap['summary']['compliance_status']);

        // 2. Trích xuất tiếp theo mùa vụ hiện tại (2026) -> tạo v2, nhưng v1 vẫn giữ nguyên snapshot 2025
        $resCur = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/extract-evidence", [
                'extraction_type' => 'PHI_JOURNAL',
                'crop_season_id' => $currentSeason->id,
            ]);

        $resCur->assertStatus(201);
        $curSnap = $resCur->json('data.current_version.extracted_snapshot');
        $this->assertEquals(2, $resCur->json('data.current_version.version_number'));
        $this->assertEquals($currentSeason->id, $curSnap['scope']['crop_season_id']);
        $this->assertEquals(1, $curSnap['summary']['phi_violation_harvests_count']);
        $this->assertEquals('VIOLATION_DETECTED', $curSnap['summary']['compliance_status']);

        // Xác nhận v1 trong DB không bị ghi đè dữ liệu hiện tại
        $v1Model = EvidenceVersionModel::find($v1Id);
        $this->assertEquals($pastSeason->id, $v1Model->extracted_snapshot['scope']['crop_season_id']);
        $this->assertEquals('COMPLIANT', $v1Model->extracted_snapshot['summary']['compliance_status']);
    }

    public function test_capital_equity_links_to_valid_indicator_and_cross_tenant_season_is_blocked(): void
    {
        Storage::fake('local');
        $ctxA = $this->createContext('CAP_A');
        $ctxB = $this->createContext('CAP_B');

        $m1 = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctxA['coop']->id,
            'member_code' => 'TV-CAP-1',
            'identity_information' => ['full_name' => 'Xã viên Góp vốn 1'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);

        CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $m1->id,
            'contribution_type' => 'CASH',
            'amount' => 100000000,
            'actual_amount' => 100000000,
            'status' => 'PAID',
            'transaction_date' => '2026-01-15',
        ]);

        $resCap = $this->withHeaders($ctxA['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctxA['app']->id}/extract-evidence", [
                'extraction_type' => 'CAPITAL_EQUITY',
            ]);

        $resCap->assertStatus(201);
        // Phải gắn đúng chỉ tiêu tồn tại trong DB (TC-A.2.1), không gắn nhầm TC-A.1.1 hay TC-A.2.2 không tồn tại
        $this->assertEquals('TC-A.2.1', $resCap->json('data.criterion_code'));
        $this->assertFalse($resCap->json('data.current_version.extracted_snapshot.summary.is_compliant'));

        // Cross-tenant crop_season_id check
        $unitB = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ctxB['coop']->id,
            'unit_code' => 'PUC-B-01',
            'name' => 'Vùng HTX B',
            'crop' => 'Ớt chuông',
            'area' => 3.0,
            'status' => 'ACTIVE',
        ]);
        $seasonB = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitB->id,
            'name' => 'Mùa vụ HTX B',
            'crop' => 'Ớt chuông',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-12-31',
            'status' => 'ACTIVE',
        ]);

        $crossRes = $this->withHeaders($ctxA['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctxA['app']->id}/extract-evidence", [
                'extraction_type' => 'PHI_JOURNAL',
                'crop_season_id' => $seasonB->id,
            ]);

        $crossRes->assertStatus(403);
        $crossRes->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');
    }
}
