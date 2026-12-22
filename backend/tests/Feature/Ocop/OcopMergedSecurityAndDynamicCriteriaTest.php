<?php

namespace Tests\Feature\Ocop;

use App\Shared\Domain\Contracts\MalwareScannerInterface;
use App\Shared\Domain\ValueObjects\MalwareScanResult;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Settings;
use Tests\TestCase;

/**
 * Post-merge security, RBAC/SoD, OWASP DOCX hardening, tenant isolation,
 * and dual-feature synergy tests for dynamic OCOP criteria.
 */
class OcopMergedSecurityAndDynamicCriteriaTest extends TestCase
{
    use RefreshDatabase;

    private string $coopAId;

    private string $coopBId;

    protected function setUp(): void
    {
        parent::setUp();

        $coopA = CooperativeModel::create([
            'cooperative_code' => 'HTX-SEC-A',
            'legal_name' => 'HTX Nông nghiệp Tân Tiến',
            'status' => 'ACTIVE',
        ]);
        $this->coopAId = (string) $coopA->id;

        $coopB = CooperativeModel::create([
            'cooperative_code' => 'HTX-SEC-B',
            'legal_name' => 'HTX Xanh Mê Linh',
            'status' => 'ACTIVE',
        ]);
        $this->coopBId = (string) $coopB->id;
    }

    /**
     * @param  array<int, string>  $permissionCodes
     * @return array{user: UserModel, headers: array<string, string>}
     */
    private function createUserWithRole(string $roleCode, array $permissionCodes, ?string $coopId = null): array
    {
        $coopId = $coopId ?? $this->coopAId;
        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopId,
            'username' => strtolower($roleCode).'_'.Str::lower(Str::random(5)),
            'email' => strtolower($roleCode).'_'.Str::lower(Str::random(5)).'@htx.local',
            'password' => Hash::make('password123'),
            'full_name' => "Test {$roleCode}",
            'status' => 'ACTIVE',
            'must_change_password' => false,
        ]);

        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode, 'is_system' => true]
        );

        foreach ($permissionCodes as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'OCOP']
            );
            DB::table('role_permissions')->insertOrIgnore([
                'role_id' => $role->id,
                'permission_id' => $perm->id,
            ]);
        }

        DB::table('user_roles')->insert([
            'user_id' => $user->id,
            'role_id' => $role->id,
        ]);

        $token = $user->createToken('test')->plainTextToken;

        return [
            'user' => $user,
            'headers' => [
                'Authorization' => 'Bearer '.$token,
                'X-Cooperative-Id' => $coopId,
            ],
        ];
    }

    private function makeCleanDocxUpload(string $filename = 'bo-tieu-chi-ocop.docx'): UploadedFile
    {
        $prevEscaping = Settings::isOutputEscapingEnabled();
        Settings::setOutputEscapingEnabled(true);
        try {
            $phpWord = new PhpWord;
            $table = $phpWord->addSection()->addTable();
            $table->addRow();
            foreach (['Mã', 'Tên tiêu chí / chỉ tiêu', 'Mô tả minh chứng', 'Điểm tối đa'] as $h) {
                $table->addCell(2000)->addText($h);
            }
            $rows = [
                ['PHẦN A', 'Sản phẩm & Cộng đồng', '', '60'],
                ['TC-A.1', 'Vùng nguyên liệu', '', '60'],
                ['TC-A.1.1 (*)', 'Nguyên liệu địa phương', 'Hồ sơ WebGIS & bảng kê', '60'],
                ['PHẦN B', 'Chất lượng & Chuyển đổi số', '', '40'],
                ['TC-B.1', 'Truy xuất nguồn gốc', '', '40'],
                ['TC-B.1.1 (*)', 'Mã QR GS1 TCVN 12850:2019', 'Tem QR truy xuất lô hàng', '40'],
            ];
            foreach ($rows as $row) {
                $table->addRow();
                foreach ($row as $cell) {
                    $table->addCell(2000)->addText($cell);
                }
            }
            $path = tempnam(sys_get_temp_dir(), 'sec_docx_').'.docx';
            IOFactory::createWriter($phpWord, 'Word2007')->save($path);
        } finally {
            Settings::setOutputEscapingEnabled($prevEscaping);
        }

        return new UploadedFile(
            $path,
            $filename,
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            null,
            true
        );
    }

    private function makeCustomZipDocx(array $entries, string $filename = 'malicious.docx'): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'mal_docx_').'.docx';
        $zip = new \ZipArchive;
        $zip->open($path, \ZipArchive::CREATE | \ZipArchive::OVERWRITE);
        foreach ($entries as $entryName => $content) {
            $zip->addFromString($entryName, $content);
        }
        $zip->close();

        return new UploadedFile(
            $path,
            $filename,
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            null,
            true
        );
    }

    public function test_htx_owner_without_manage_permission_is_forbidden_from_modifying_national_criteria(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local', 'security.malware_scan.enabled' => false]);

        $admin = $this->createUserWithRole('CRITERIA_ADMIN', ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE']);
        $htxOwner = $this->createUserWithRole('HTX_OWNER', ['OCOP_CRITERIA.READ', 'OCOP_APPLICATION.READ', 'OCOP_APPLICATION.CREATE']);

        $verResp = $this->withHeaders($admin['headers'])->postJson('/api/v1/ocop/criteria-versions', [
            'version_code' => 'OCOP-SOD-'.Str::random(4),
            'name' => 'Bộ tiêu chí kiểm thử SoD',
        ])->assertStatus(201);
        $versionId = (string) $verResp->json('data.id');

        // Chuyển ngữ cảnh xác thực sang HTX_OWNER (không có OCOP_CRITERIA.MANAGE)
        $this->app['auth']->forgetGuards();

        // HTX_OWNER có quyền đọc nhưng tuyệt đối không được nhập/nhân bản/xóa/lưu trữ bộ tiêu chí quốc gia
        $this->withHeaders($htxOwner['headers'])->getJson("/api/v1/ocop/criteria-versions/{$versionId}")->assertStatus(200);
        $this->withHeaders($htxOwner['headers'])->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $this->makeCleanDocxUpload(),
            'version_code' => 'OCOP-FORBIDDEN-'.Str::random(4),
            'name' => 'Thử nhập trái phép',
        ])->assertStatus(403);
        $this->withHeaders($htxOwner['headers'])->postJson("/api/v1/ocop/criteria-versions/{$versionId}/clone", [
            'version_code' => 'OCOP-CLONE-FAIL',
            'name' => 'Clone trái phép',
        ])->assertStatus(403);
        $this->withHeaders($htxOwner['headers'])->postJson("/api/v1/ocop/criteria-versions/{$versionId}/archive")->assertStatus(403);
        $this->withHeaders($htxOwner['headers'])->deleteJson("/api/v1/ocop/criteria-versions/{$versionId}")->assertStatus(403);
    }

    public function test_docx_import_blocks_xxe_macro_and_zip_slip_without_creating_draft(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local', 'security.malware_scan.enabled' => false]);

        $admin = $this->createUserWithRole('CRITERIA_ADMIN', ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE']);
        $contentTypes = '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>';
        $normalDoc = '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body/></w:document>';

        // 1. XXE DTD/ENTITY payload
        $xxeDoc = '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><w:document>&xxe;</w:document>';
        $xxeResp = $this->withHeaders($admin['headers'])->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $this->makeCustomZipDocx(['[Content_Types].xml' => $contentTypes, 'word/document.xml' => $xxeDoc], 'xxe.docx'),
            'version_code' => 'OCOP-XXE-01',
            'name' => 'XXE Attempt',
        ]);
        $xxeResp->assertStatus(422);
        $xxeResp->assertJsonPath('error.code', 'ERR_DOCX_XXE_FORBIDDEN');

        // 2. VBA Macro payload
        $macroResp = $this->withHeaders($admin['headers'])->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $this->makeCustomZipDocx([
                '[Content_Types].xml' => $contentTypes,
                'word/document.xml' => $normalDoc,
                'word/vbaProject.bin' => 'FAKE_VBA_BINARY',
            ], 'macro.docx'),
            'version_code' => 'OCOP-MACRO-01',
            'name' => 'Macro Attempt',
        ]);
        $macroResp->assertStatus(422);
        $macroResp->assertJsonPath('error.code', 'ERR_DOCX_MACRO_FORBIDDEN');

        // 3. Zip Slip Path Traversal payload
        $slipResp = $this->withHeaders($admin['headers'])->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $this->makeCustomZipDocx([
                '[Content_Types].xml' => $contentTypes,
                'word/document.xml' => $normalDoc,
                '../../evil.txt' => 'traversal',
            ], 'zipslip.docx'),
            'version_code' => 'OCOP-SLIP-01',
            'name' => 'ZipSlip Attempt',
        ]);
        $slipResp->assertStatus(422);
        $slipResp->assertJsonPath('error.code', 'ERR_DOCX_PATH_TRAVERSAL');

        $this->assertSame(0, CriteriaVersionModel::whereIn('version_code', ['OCOP-XXE-01', 'OCOP-MACRO-01', 'OCOP-SLIP-01'])->count());
        $this->assertSame([], Storage::disk('local')->allFiles('criteria-imports'));
    }

    public function test_docx_import_malware_guard_blocks_infected_file_and_records_audit(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local', 'security.malware_scan.enabled' => true]);

        $this->app->bind(MalwareScannerInterface::class, fn () => new class implements MalwareScannerInterface
        {
            public function scanFile(string $filePath): MalwareScanResult
            {
                return MalwareScanResult::infected('clamav', 'Win.Test.EICAR_HDB-1', 5);
            }

            public function scanBinary(string $binary): MalwareScanResult
            {
                return MalwareScanResult::infected('clamav', 'Win.Test.EICAR_HDB-1', 5);
            }
        });

        $admin = $this->createUserWithRole('CRITERIA_ADMIN', ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE']);

        $resp = $this->withHeaders($admin['headers'])->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $this->makeCleanDocxUpload('eicar-test.docx'),
            'version_code' => 'OCOP-EICAR-01',
            'name' => 'Infected File Attempt',
        ]);

        $resp->assertStatus(422);
        $resp->assertJsonPath('error.code', 'ERR_MALWARE_DETECTED');
        $this->assertDatabaseMissing('criteria_versions', ['version_code' => 'OCOP-EICAR-01']);
        $this->assertSame([], Storage::disk('local')->allFiles('criteria-imports'));
        $this->assertDatabaseHas('audit_events', [
            'action' => 'MALWARE_UPLOAD_BLOCKED',
            'entity_type' => 'OCOP_CRITERIA_IMPORT',
        ]);
    }

    public function test_source_document_blocks_tampered_path_and_deleting_draft_cleans_up_file(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local', 'security.malware_scan.enabled' => false]);

        $admin = $this->createUserWithRole('CRITERIA_ADMIN', ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE']);

        $importResp = $this->withHeaders($admin['headers'])->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $this->makeCleanDocxUpload('..\\..\\bo_tieu_chi_2026.docx'),
            'version_code' => 'OCOP-CLEANUP-'.Str::random(4),
            'name' => 'Bộ tiêu chí kiểm thử dọn tệp',
        ])->assertStatus(201);

        $versionId = (string) $importResp->json('data.id');
        $storedPath = "criteria-imports/{$versionId}/source.docx";
        Storage::disk('local')->assertExists($storedPath);

        // Tên tệp lưu trữ đã được làm sạch khỏi ký tự đường dẫn
        $savedOriginalName = (string) $importResp->json('data.source_reference.import.original_name');
        $this->assertStringNotContainsString('..', $savedOriginalName);
        $this->assertStringNotContainsString('\\', $savedOriginalName);

        // Tải tệp gốc thành công và header sạch
        $download = $this->withHeaders($admin['headers'])->get("/api/v1/ocop/criteria-versions/{$versionId}/source-document");
        $download->assertStatus(200);

        // Nếu source_reference.import.path bị sửa trái phép ra ngoài thư mục criteria-imports -> chặn 404
        $version = CriteriaVersionModel::findOrFail($versionId);
        $tamperedRef = $version->source_reference;
        $tamperedRef['import']['path'] = '../.env';
        $version->update(['source_reference' => $tamperedRef]);
        $this->withHeaders($admin['headers'])
            ->get("/api/v1/ocop/criteria-versions/{$versionId}/source-document")
            ->assertStatus(404)
            ->assertJsonPath('error.code', 'CRITERIA_SOURCE_NOT_FOUND');

        // Khôi phục path hợp lệ rồi xóa bản nháp -> tệp trong storage phải được dọn sạch
        $tamperedRef['import']['path'] = $storedPath;
        $version->update(['source_reference' => $tamperedRef]);
        $this->withHeaders($admin['headers'])->deleteJson("/api/v1/ocop/criteria-versions/{$versionId}")->assertStatus(200);
        Storage::disk('local')->assertMissing($storedPath);
    }

    public function test_merged_clone_preserves_main_and_feature_fields_and_supports_both_route_styles(): void
    {
        $admin = $this->createUserWithRole('CRITERIA_ADMIN', ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE']);
        $headers = $admin['headers'];

        $vResp = $this->withHeaders($headers)->postJson('/api/v1/ocop/criteria-versions', [
            'version_code' => 'OCOP-DUAL-'.Str::random(4),
            'name' => 'Bộ tiêu chí hợp nhất',
        ])->assertStatus(201);
        $versionId = (string) $vResp->json('data.id');

        $this->withHeaders($headers)->patchJson("/api/v1/ocop/criteria-versions/{$versionId}", [
            'product_group_code' => 'sp-01',
            'star_thresholds' => ['5' => 92, '4' => 72, '3' => 52, '2' => 30],
        ])->assertStatus(200);

        $gId = (string) $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/groups", [
            'code' => 'GA',
            'name' => 'Phần A',
        ])->assertStatus(201)->json('data.id');

        // Kiểm tra cả 2 kiểu route cập nhật nhóm (main: /criteria-groups/{id} và feature: /criteria-versions/{v}/groups/{g})
        $this->withHeaders($headers)->patchJson("/api/v1/ocop/criteria-groups/{$gId}", ['name' => 'Phần A (direct)'])->assertStatus(200);
        $this->withHeaders($headers)->patchJson("/api/v1/ocop/criteria-versions/{$versionId}/groups/{$gId}", ['name' => 'Phần A (nested)'])->assertStatus(200);

        $cId = (string) $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-groups/{$gId}/criteria", [
            'code' => 'TC-A.1',
            'name' => 'Tiêu chí 1',
            'max_score' => 100,
        ])->assertStatus(201)->json('data.id');

        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria/{$cId}/indicators", [
            'code' => 'TC-A.1.1',
            'name' => 'Chỉ tiêu hợp nhất',
            'max_score' => 100,
            'mandatory' => true,
            'required_evidence_tags' => ['MC_01_LAND_USE'],
            'scoring_options' => [
                ['score' => 100, 'label' => 'Đạt tối đa', 'description' => 'Đủ minh chứng'],
                ['score' => 50, 'label' => 'Đạt cơ bản', 'description' => 'Một phần'],
            ],
        ])->assertStatus(201);

        // Nhân bản phải giữ nguyên đồng thời star_thresholds, product_group_code, required_evidence_tags và scoring_options
        $cloneResp = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/clone", [
            'version_code' => 'OCOP-DUAL-CLONE-'.Str::random(4),
            'name' => 'Bản sao hợp nhất',
        ])->assertStatus(201);

        $cloneResp->assertJsonPath('data.product_group_code', 'sp-01');
        $cloneResp->assertJsonPath('data.star_thresholds.4', 72);
        $cloneResp->assertJsonPath('data.groups.0.criteria.0.indicators.0.required_evidence_tags.0', 'MC_01_LAND_USE');
        $cloneResp->assertJsonPath('data.groups.0.criteria.0.indicators.0.scoring_options.0.score', 100);
    }

    public function test_cross_tenant_isolation_blocks_other_cooperative_from_dynamic_ocop_dossier(): void
    {
        $admin = $this->createUserWithRole('CRITERIA_ADMIN', ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE']);
        $ownerA = $this->createUserWithRole('HTX_OWNER', [
            'OCOP_CRITERIA.READ',
            'OCOP_APPLICATION.READ',
            'OCOP_APPLICATION.CREATE',
            'OCOP_APPLICATION.UPDATE',
        ], $this->coopAId);
        $ownerB = $this->createUserWithRole('HTX_OWNER', [
            'OCOP_CRITERIA.READ',
            'OCOP_APPLICATION.READ',
            'OCOP_APPLICATION.CREATE',
            'OCOP_APPLICATION.UPDATE',
        ], $this->coopBId);

        // Tạo phiên bản tiêu chí PUBLISHED 100đ
        $vId = (string) $this->withHeaders($admin['headers'])->postJson('/api/v1/ocop/criteria-versions', [
            'version_code' => 'OCOP-TENANT-'.Str::random(4),
            'name' => 'Bộ tiêu chí kiểm thử cô lập tenant',
        ])->assertStatus(201)->json('data.id');
        $gId = (string) $this->withHeaders($admin['headers'])->postJson("/api/v1/ocop/criteria-versions/{$vId}/groups", [
            'code' => 'GA',
            'name' => 'Phần A',
        ])->assertStatus(201)->json('data.id');
        $cId = (string) $this->withHeaders($admin['headers'])->postJson("/api/v1/ocop/criteria-groups/{$gId}/criteria", [
            'code' => 'TC-A.1',
            'name' => 'Tiêu chí 1',
            'max_score' => 100,
        ])->assertStatus(201)->json('data.id');
        $this->withHeaders($admin['headers'])->postJson("/api/v1/ocop/criteria/{$cId}/indicators", [
            'code' => 'TC-NEW-99',
            'name' => 'Chỉ tiêu mới không có gợi ý tự động',
            'max_score' => 100,
            'mandatory' => true,
        ])->assertStatus(201);
        $this->withHeaders($admin['headers'])->postJson("/api/v1/ocop/criteria-versions/{$vId}/publish")->assertStatus(200);

        $productA = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopAId,
            'product_code' => 'PRD-TANTIEN-'.Str::random(4),
            'product_name' => 'Ớt chuông Sweet Palermo Đỏ',
            'category' => 'Thực phẩm',
            'status' => 'ACTIVE',
        ]);

        $appA = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopAId,
            'product_id' => $productA->id,
            'criteria_version_id' => $vId,
            'application_number' => 'HS-SEC-2026-001',
            'application_type' => 'NEW_EVALUATION',
            'status' => 'SELF_ASSESSING',
            'target_star' => 4,
        ]);

        // Chủ thể A truy cập bình thường và nhận suggested_score = null cho chỉ tiêu mới
        $this->app['auth']->forgetGuards();
        $suggestA = $this->withHeaders($ownerA['headers'])
            ->getJson("/api/v1/ocop/applications/{$appA->id}/score-suggestions")
            ->assertStatus(200);
        $this->assertNull($suggestA->json('data.suggestions.TC-NEW-99.suggested_score'));
        $this->assertFalse((bool) $suggestA->json('data.suggestions.TC-NEW-99.has_auto_suggestion'));

        // Chủ thể B (HTX khác) bị chặn hoàn toàn (403/404) trên mọi endpoint của hồ sơ A
        $this->app['auth']->forgetGuards();
        $showB = $this->withHeaders($ownerB['headers'])->getJson("/api/v1/ocop/applications/{$appA->id}");
        $this->assertContains($showB->getStatusCode(), [403, 404]);

        $suggestB = $this->withHeaders($ownerB['headers'])->getJson("/api/v1/ocop/applications/{$appA->id}/score-suggestions");
        $this->assertContains($suggestB->getStatusCode(), [403, 404]);

        $assessB = $this->withHeaders($ownerB['headers'])->postJson("/api/v1/ocop/applications/{$appA->id}/self-assessments", [
            'indicator_id' => 'TC-NEW-99',
            'score' => 80,
            'explanation' => 'Truy cập trái phép chéo HTX',
        ]);
        $this->assertContains($assessB->getStatusCode(), [403, 404]);
    }
}
