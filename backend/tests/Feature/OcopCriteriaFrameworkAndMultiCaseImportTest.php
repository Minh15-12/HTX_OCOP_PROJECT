<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaFrameworkModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use Tests\TestCase;

/**
 * Kiểm thử Bộ tiêu chí tổng thể (`criteria_frameworks`) và 2 kịch bản nhập tệp Word:
 * - Trường hợp 1: Nhập 1 lần 1 tệp Word tổng chứa nhiều bộ sản phẩm OCOP vào cùng 1 Framework (đã có hoặc tạo mới).
 * - Trường hợp 2: Nhập nhiều lần từng tệp Word cho từng bộ sản phẩm khác nhau (`SP01`, `SP02`, `SP11`) vào chung 1 Framework.
 */
class OcopCriteriaFrameworkAndMultiCaseImportTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake((string) config('filesystems.evidence_disk', 'local'));
    }

    private function authHeaders(bool $manage = true): array
    {
        $cooperative = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_FW_'.Str::random(4),
            'legal_name' => 'Hợp tác xã Test Framework',
            'status' => 'ACTIVE',
        ]);

        $roleName = $manage ? 'CRITERIA_FW_ADMIN' : 'CRITERIA_FW_READER';
        $role = RoleModel::firstOrCreate(
            ['name' => $roleName],
            ['id' => (string) Str::uuid(), 'code' => $roleName, 'display_name' => $roleName, 'description' => $roleName]
        );

        $codes = $manage ? ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE'] : ['OCOP_CRITERIA.READ'];
        $ids = [];
        foreach ($codes as $code) {
            $ids[] = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'OCOP']
            )->id;
        }
        $role->permissions()->syncWithoutDetaching($ids);

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'fw_'.Str::random(5),
            'email' => 'fw_'.Str::random(5).'@ocop.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Framework Tester',
            'cooperative_id' => $cooperative->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return [
            'Authorization' => 'Bearer '.$user->createToken('t')->plainTextToken,
            'Accept' => 'application/json',
        ];
    }

    /** @param  array<int, array{heading: string, rows: array<int, array<int, string>>}>  $sections */
    private function buildDocx(array $sections): string
    {
        $phpWord = new PhpWord;
        $section = $phpWord->addSection();
        foreach ($sections as $item) {
            if ($item['heading'] !== '') {
                $section->addText($item['heading']);
            }
            $table = $section->addTable();
            $table->addRow();
            foreach (['Mã', 'Tên tiêu chí / chỉ tiêu', 'Mô tả minh chứng', 'Điểm tối đa'] as $h) {
                $table->addCell(2000)->addText($h);
            }
            foreach ($item['rows'] as $row) {
                $table->addRow();
                foreach ($row as $cell) {
                    $table->addCell(2000)->addText($cell);
                }
            }
        }

        $path = tempnam(sys_get_temp_dir(), 'fw_imp').'.docx';
        IOFactory::createWriter($phpWord, 'Word2007')->save($path);
        $content = (string) file_get_contents($path);
        @unlink($path);

        return $content;
    }

    /** @return array<int, array<int, string>> */
    private function valid100Rows(string $prefix = 'A'): array
    {
        return [
            ["PHẦN {$prefix}", "Nhóm {$prefix}1", '', '60'],
            ["TC-{$prefix}.1", "Tiêu chí {$prefix}1", '', '60'],
            ["TC-{$prefix}.1.1 (*)", "Chỉ tiêu {$prefix}1", 'Minh chứng 1', '60'],
            ['PHẦN B', 'Nhóm B1', '', '40'],
            ['TC-B.1', 'Tiêu chí B1', '', '40'],
            ['TC-B.1.1', 'Chỉ tiêu B1', 'Minh chứng 2', '40'],
        ];
    }

    /** @return array<int, array<int, string>> */
    private function partial80Rows(): array
    {
        return [
            ['PHẦN A', 'Nhóm A', '', '80'],
            ['TC-A.1', 'Tiêu chí A', '', '80'],
            ['TC-A.1.1', 'Chỉ tiêu A', 'Minh chứng', '80'],
        ];
    }

    public function test_case_2_incremental_single_imports_into_same_framework_with_duplicate_guard_and_replace(): void
    {
        $headers = $this->authHeaders(true);

        // 1. Tạo Bộ tiêu chí tổng thể mới (VD: QĐ mới năm 2026)
        $fwResp = $this->withHeaders($headers)->postJson('/api/v1/ocop/criteria-frameworks', [
            'code' => 'OCOP-QD2026-TEST',
            'name' => 'Bộ tiêu chí Quốc gia OCOP năm 2026',
            'legal_document_number' => '999/QĐ-TTg',
            'effective_from' => '2026-01-01',
        ])->assertStatus(201);

        $frameworkId = (string) $fwResp->json('data.id');
        $fwResp->assertJsonPath('data.status', 'DRAFT');

        // 2. Nhập lần 1: Bộ sản phẩm SP01 (Rau củ quả tươi)
        $fileSp01 = UploadedFile::fake()->createWithContent('sp01.docx', $this->buildDocx([
            ['heading' => 'BỘ SẢN PHẨM SỐ 01: Rau, củ, quả, hạt tươi', 'rows' => $this->valid100Rows('A')],
        ]));
        $imp1 = $this->withHeaders($headers)->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $fileSp01,
            'version_code' => 'OCOP-QD2026-TEST-SP01',
            'name' => 'Rau, củ, quả, hạt tươi (QĐ 999)',
            'framework_id' => $frameworkId,
            'product_group_code' => 'sp-01', // kiểm tra tự chuẩn hóa sang SP01
        ])->assertStatus(201);

        $imp1->assertJsonPath('data.framework_id', $frameworkId);
        $imp1->assertJsonPath('data.product_group_code', 'SP01');
        $imp1->assertJsonPath('data.effective_from', '2026-01-01');

        // 3. Nhập lần 2: Bộ sản phẩm SP11 (Chè) vào CHUNG Bộ tiêu chí tổng thể
        $fileSp11 = UploadedFile::fake()->createWithContent('sp11.docx', $this->buildDocx([
            ['heading' => 'BỘ SẢN PHẨM SỐ 11: Chè tươi, chè chế biến', 'rows' => $this->partial80Rows()],
        ]));
        $imp2 = $this->withHeaders($headers)->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $fileSp11,
            'version_code' => 'OCOP-QD2026-TEST-SP11',
            'name' => 'Chè tươi, chè chế biến (QĐ 999)',
            'framework_id' => $frameworkId,
            'product_group_code' => 'SP11',
        ])->assertStatus(201);
        $imp2->assertJsonPath('data.product_group_code', 'SP11');

        // 4. Nhập trùng SP11 mà không bật replace_existing_draft -> bị chặn 409
        $fileSp11Dup = UploadedFile::fake()->createWithContent('sp11-v2.docx', $this->buildDocx([
            ['heading' => 'BỘ SẢN PHẨM SỐ 11: Chè sửa đổi', 'rows' => $this->valid100Rows('C')],
        ]));
        $this->withHeaders($headers)->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $fileSp11Dup,
            'version_code' => 'OCOP-QD2026-TEST-SP11',
            'name' => 'Chè sửa đổi (QĐ 999)',
            'framework_id' => $frameworkId,
            'product_group_code' => 'SP11',
        ])->assertStatus(409)->assertJsonPath('error.code', 'DUPLICATE_PRODUCT_GROUP_DRAFT');

        // 5. Bật replace_existing_draft = 1 -> thay thế bản nháp SP11 cũ thành công (100đ)
        $fileSp11Replace = UploadedFile::fake()->createWithContent('sp11-replace.docx', $this->buildDocx([
            ['heading' => 'BỘ SẢN PHẨM SỐ 11: Chè bản chuẩn 100đ', 'rows' => $this->valid100Rows('C')],
        ]));
        $impReplace = $this->withHeaders($headers)->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $fileSp11Replace,
            'version_code' => 'OCOP-QD2026-TEST-SP11',
            'name' => 'Chè bản chuẩn 100đ (QĐ 999)',
            'framework_id' => $frameworkId,
            'product_group_code' => 'SP11',
            'replace_existing_draft' => '1',
        ])->assertStatus(201);
        $impReplace->assertJsonPath('meta.replaced_version_code', 'OCOP-QD2026-TEST-SP11');

        // 6. Kiểm tra danh sách Framework gom đúng 2 bộ SP (SP01, SP11)
        $showFw = $this->withHeaders($headers)->getJson("/api/v1/ocop/criteria-frameworks/{$frameworkId}")->assertOk();
        $showFw->assertJsonPath('data.version_count', 2);
        $showFw->assertJsonPath('data.draft_count', 2);
        $this->assertEqualsCanonicalizing(['SP01', 'SP11'], $showFw->json('data.covered_product_groups'));

        // 7. Phát hành Bộ tiêu chí tổng thể -> cả 2 bộ SP đủ 100đ được phát hành đồng loạt
        $pubResp = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-frameworks/{$frameworkId}/publish", [
            'publish_ready_drafts' => true,
        ])->assertOk();
        $pubResp->assertJsonPath('data.status', 'PUBLISHED');
        $pubResp->assertJsonPath('data.published_count', 2);
        $pubResp->assertJsonPath('data.draft_count', 0);

        // 8. Lưu trữ cả Bộ tiêu chí tổng thể -> toàn bộ bản con chuyển ARCHIVED
        $archResp = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-frameworks/{$frameworkId}/archive")->assertOk();
        $archResp->assertJsonPath('data.status', 'ARCHIVED');
        $archResp->assertJsonPath('data.archived_count', 2);
        $this->assertSame(
            0,
            CriteriaVersionModel::where('framework_id', $frameworkId)->where('status', 'PUBLISHED')->count()
        );
    }

    public function test_case_1_batch_import_creates_new_framework_and_applies_product_group_overrides(): void
    {
        $headers = $this->authHeaders(true);

        $multiDocx = $this->buildDocx([
            ['heading' => 'BỘ TIÊU CHÍ SẢN PHẨM SỐ 01: Rau, củ, quả, hạt tươi', 'rows' => $this->valid100Rows('A')],
            ['heading' => 'BỘ TIÊU CHÍ SẢN PHẨM SỐ 27: Sản phẩm chế biến mới mở rộng', 'rows' => $this->partial80Rows()],
            ['heading' => 'BỘ TIÊU CHÍ SẢN PHẨM SỐ 105: Dịch vụ số nông thôn', 'rows' => $this->valid100Rows('E')],
        ]);

        // 1. Preview phát hiện đủ 3 bộ sản phẩm (không bị giới hạn 26 bộ hay 2 chữ số)
        $previewFile = UploadedFile::fake()->createWithContent('tong-hop.docx', $multiDocx);
        $preview = $this->withHeaders($headers)->post('/api/v1/ocop/criteria-versions/import-document/preview', [
            'file' => $previewFile,
        ])->assertOk();
        $preview->assertJsonPath('data.is_multi_set', true);
        $preview->assertJsonPath('data.set_count', 3);
        $preview->assertJsonPath('data.detected_sets.1.suggested_product_group_code', 'SP27');
        $preview->assertJsonPath('data.detected_sets.2.suggested_product_group_code', 'SP105');

        // 2. Nhập hàng loạt 2 bộ (index 1 & 2), tạo luôn Bộ tiêu chí tổng thể mới và override mục 2 thành mã tùy biến
        $batchFile = UploadedFile::fake()->createWithContent('tong-hop.docx', $multiDocx);
        $batchResp = $this->withHeaders($headers)->post('/api/v1/ocop/criteria-versions/import-document/batch', [
            'file' => $batchFile,
            'version_code_prefix' => 'QD2027',
            'selected_indexes' => [1, 2],
            'product_group_overrides' => [
                2 => 'sp-28',
            ],
            'new_framework_code' => 'OCOP-QD2027-BATCH',
            'new_framework_name' => 'Bộ tiêu chí OCOP tổng hợp 2027',
            'new_framework_legal_doc' => '2027/QĐ-TTg',
        ])->assertStatus(201);

        $batchResp->assertJsonCount(2, 'data');
        $batchResp->assertJsonPath('data.0.version.product_group_code', 'SP01');
        $batchResp->assertJsonPath('data.1.version.product_group_code', 'SP28');
        $batchResp->assertJsonPath('data.1.version.version_code', 'QD2027-SP28');

        $framework = CriteriaFrameworkModel::where('code', 'OCOP-QD2027-BATCH')->firstOrFail();
        $this->assertSame($framework->id, $batchResp->json('data.0.version.framework_id'));
        $this->assertSame($framework->id, $batchResp->json('data.1.version.framework_id'));

        // 3. Publish Framework: SP01 (100đ) được phát hành, SP28 (80đ) giữ lại ở DRAFT và báo rõ trong skipped_drafts
        $pubResp = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-frameworks/{$framework->id}/publish")->assertOk();
        $pubResp->assertJsonPath('data.status', 'PUBLISHED');
        $pubResp->assertJsonPath('data.published_count', 1);
        $pubResp->assertJsonPath('data.draft_count', 1);
        $pubResp->assertJsonCount(1, 'meta.skipped_drafts');
        $pubResp->assertJsonPath('meta.skipped_drafts.0.version_code', 'QD2027-SP28');
    }

    public function test_framework_rbac_and_delete_draft_guard(): void
    {
        $readerHeaders = $this->authHeaders(false);
        $adminHeaders = $this->authHeaders(true);

        $this->withHeaders($readerHeaders)->postJson('/api/v1/ocop/criteria-frameworks', [
            'code' => 'FORBIDDEN-FW',
            'name' => 'Không đủ quyền',
        ])->assertStatus(403);

        // Xóa cache guard giữa 2 Bearer token khác nhau trong cùng 1 test case
        app('auth')->forgetGuards();

        $fwId = (string) $this->withHeaders($adminHeaders)->postJson('/api/v1/ocop/criteria-frameworks', [
            'code' => 'DRAFT-FW-DEL',
            'name' => 'Bộ nháp để xóa',
        ])->assertStatus(201)->json('data.id');

        // Reader vẫn đọc được danh sách
        app('auth')->forgetGuards();
        $this->withHeaders($readerHeaders)->getJson('/api/v1/ocop/criteria-frameworks')->assertOk();

        // Admin xóa được Framework nháp chưa phát hành
        app('auth')->forgetGuards();
        $this->withHeaders($adminHeaders)->deleteJson("/api/v1/ocop/criteria-frameworks/{$fwId}")->assertOk();
        $this->assertNull(CriteriaFrameworkModel::find($fwId));
    }
}
