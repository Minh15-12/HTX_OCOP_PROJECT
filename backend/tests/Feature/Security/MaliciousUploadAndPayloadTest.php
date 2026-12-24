<?php

namespace Tests\Feature\Security;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Export\OpenXmlSpreadsheetService;
use App\Shared\Infrastructure\Security\UploadedFileSecurityValidator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\FarmingLogAttachmentService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Modules\Report\Application\Services\OcopDocumentService;
use Tests\TestCase;
use ZipArchive;

/**
 * Level 1 Security Test Suite (OWASP ASVS V4, V5, V12.1–V12.3, V13 + WSTG-INPV / WSTG-BUSL).
 *
 * Exercises safe, controlled malicious-input & spoofed-upload test cases on isolated local storage/DB.
 */
class MaliciousUploadAndPayloadTest extends TestCase
{
    private function createCoopContext(string $roleCode = 'HTX_OWNER'): array
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_SEC_'.Str::upper(Str::random(4)),
            'legal_name' => 'HTX Kiểm Thử Bảo Mật '.Str::random(4),
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode, 'display_name' => $roleCode, 'description' => $roleCode]
        );

        foreach (['MEMBER.READ', 'OCOP_EVIDENCE.READ', 'OCOP_EVIDENCE.UPLOAD'] as $permCode) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $permCode],
                ['id' => (string) Str::uuid(), 'name' => $permCode, 'description' => $permCode, 'module' => 'SECURITY_TEST']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'sec_l1_'.Str::lower(Str::random(5)),
            'email' => 'sec_l1_'.Str::lower(Str::random(5)).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Kỹ Sư Kiểm Thử Bảo Mật',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->sync([$role->id]);
        $token = $user->createToken('sec_l1')->plainTextToken;

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'PRD-SEC-'.Str::upper(Str::random(4)),
            'product_name' => 'Ớt chuông Sweet Palermo',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-SEC-'.Str::upper(Str::random(4)),
            'name' => 'Bộ tiêu chí kiểm thử bảo mật',
            'status' => 'PUBLISHED',
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-SEC-'.Str::upper(Str::random(4)),
            'status' => 'DRAFT',
        ]);

        return [
            'coop' => $coop,
            'user' => $user,
            'token' => $token,
            'product' => $product,
            'app' => $app,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    /**
     * Build a real OOXML ZIP binary in memory for testing valid and adversarial .docx cases.
     *
     * @param  array<string, string>  $entries
     */
    private function buildZipUpload(string $filename, array $entries): UploadedFile
    {
        $tmpPath = tempnam(sys_get_temp_dir(), 'htx_docx_test_');
        $zip = new ZipArchive;
        $zip->open($tmpPath, ZipArchive::CREATE | ZipArchive::OVERWRITE);
        foreach ($entries as $entryName => $entryContent) {
            $zip->addFromString($entryName, $entryContent);
        }
        $zip->close();

        $binary = (string) file_get_contents($tmpPath);
        @unlink($tmpPath);

        return UploadedFile::fake()->createWithContent($filename, $binary);
    }

    private function validDocxEntries(): array
    {
        return [
            '[Content_Types].xml' => '<?xml version="1.0" encoding="UTF-8"?>'
                .'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                .'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                .'<Default Extension="xml" ContentType="application/xml"/>'
                .'<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
                .'</Types>',
            '_rels/.rels' => '<?xml version="1.0" encoding="UTF-8"?>'
                .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                .'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
                .'</Relationships>',
            'word/document.xml' => '<?xml version="1.0" encoding="UTF-8"?>'
                .'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
                .'<w:body><w:p><w:r><w:t>Hồ sơ minh chứng OCOP hợp lệ</w:t></w:r></w:p></w:body>'
                .'</w:document>',
        ];
    }

    // =========================================================================
    // GROUP A: MALICIOUS FILE UPLOADS (OWASP ASVS V12.1 – V12.3 / WSTG-BUSL)
    // =========================================================================

    public function test_rejects_php_script_disguised_as_pdf_and_jpg(): void
    {
        Storage::fake('local');
        $ctx = $this->createCoopContext();

        $spoofedPdf = UploadedFile::fake()->createWithContent(
            'vietgap_cert.pdf',
            "<?php echo 'benign_security_probe'; ?>"
        );

        $respPdf = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'PDF Giả Mạo PHP',
                'evidence_type' => 'CERTIFICATE',
                'file' => $spoofedPdf,
            ]);

        $respPdf->assertStatus(422);
        $this->assertDatabaseCount('evidences', 0);
        $this->assertEmpty(Storage::disk('local')->allFiles());

        $spoofedJpg = UploadedFile::fake()->createWithContent(
            'farm_photo.jpg',
            '<html><body><script>window.__xss=1</script></body></html>'
        );

        $respJpg = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'JPG Giả Mạo HTML',
                'evidence_type' => 'PROCESS_PHOTO',
                'file' => $spoofedJpg,
            ]);

        $respJpg->assertStatus(422);
        $this->assertDatabaseCount('evidences', 0);
        $this->assertEmpty(Storage::disk('local')->allFiles());
    }

    public function test_rejects_svg_with_embedded_script_and_windows_pe_renamed_as_pdf(): void
    {
        Storage::fake('local');
        $ctx = $this->createCoopContext();

        $svgFile = UploadedFile::fake()->createWithContent(
            'logo.svg',
            '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>'
        );

        $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'SVG XSS Probe',
                'evidence_type' => 'PROCESS_PHOTO',
                'file' => $svgFile,
            ])
            ->assertStatus(422);

        $peAsPdf = UploadedFile::fake()->createWithContent(
            'invoice.pdf',
            "MZ\x90\x00\x03\x00\x00\x00FAKE_PE_HEADER_PROBE"
        );

        $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'PE Binary Disguised as PDF',
                'evidence_type' => 'LEGAL_DOCUMENT',
                'file' => $peAsPdf,
            ])
            ->assertStatus(422);

        $this->assertDatabaseCount('evidences', 0);
    }

    public function test_rejects_pdf_with_embedded_javascript_or_launch_action(): void
    {
        Storage::fake('local');
        $ctx = $this->createCoopContext();

        $activePdf = UploadedFile::fake()->createWithContent(
            'active_action.pdf',
            "%PDF-1.4\n1 0 obj\n<< /OpenAction << /S /JavaScript /JS (app.alert('probe')) >> >>\nendobj\n%%EOF\n"
        );

        $resp = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'PDF Chứa JavaScript',
                'evidence_type' => 'CERTIFICATE',
                'file' => $activePdf,
            ]);

        $resp->assertStatus(422);
        $resp->assertJsonPath('error.code', 'ERR_UNSAFE_PDF_ACTIVE_CONTENT');
        $this->assertDatabaseCount('evidences', 0);
    }

    public function test_accepts_valid_macro_free_docx_and_rejects_malicious_docx_variants(): void
    {
        Storage::fake('local');
        $ctx = $this->createCoopContext();

        // 1. Valid macro-free DOCX must succeed
        $validDocx = $this->buildZipUpload('phuong_an_kinh_doanh.docx', $this->validDocxEntries());
        $okResp = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'Phương án sản xuất kinh doanh OCOP (.docx)',
                'evidence_type' => 'LEGAL_DOCUMENT',
                'file' => $validDocx,
            ]);

        $okResp->assertStatus(201);
        $okResp->assertJsonPath('data.current_version.mime_type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        $this->assertStringEndsWith('.docx', (string) $okResp->json('data.current_version.file_name'));

        // 2. Arbitrary ZIP renamed to .docx (missing word/document.xml) -> rejected
        $fakeZipDocx = $this->buildZipUpload('renamed_archive.docx', [
            'readme.txt' => 'not a word document',
        ]);
        $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'ZIP Đổi Đuôi DOCX',
                'evidence_type' => 'LEGAL_DOCUMENT',
                'file' => $fakeZipDocx,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_INVALID_DOCX_STRUCTURE');

        // 3. DOCX containing VBA macro (word/vbaProject.bin) -> rejected
        $macroEntries = $this->validDocxEntries();
        $macroEntries['word/vbaProject.bin'] = 'SIMULATED_VBA_MACRO_MARKER';
        $macroDocx = $this->buildZipUpload('macro_payload.docx', $macroEntries);
        $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'DOCX Chứa Macro VBA',
                'evidence_type' => 'LEGAL_DOCUMENT',
                'file' => $macroDocx,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_DOCX_MACRO_FORBIDDEN');

        // 4. DOCX containing XXE DOCTYPE/ENTITY declaration -> rejected
        $xxeEntries = $this->validDocxEntries();
        $xxeEntries['word/document.xml'] = '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><w:document/>';
        $xxeDocx = $this->buildZipUpload('xxe_probe.docx', $xxeEntries);
        $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'DOCX Chứa XXE DTD',
                'evidence_type' => 'LEGAL_DOCUMENT',
                'file' => $xxeDocx,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_DOCX_XXE_FORBIDDEN');

        // Only the 1 valid DOCX should exist in DB
        $this->assertDatabaseCount('evidences', 1);
    }

    public function test_sanitizes_path_traversal_and_double_extension_filenames_and_detects_tampering(): void
    {
        Storage::fake('local');
        $ctx = $this->createCoopContext();

        $validPdf = UploadedFile::fake()->createWithContent(
            '../../etc/passwd.php.pdf',
            "%PDF-1.4\n1 0 obj\n<< /Title (Path Traversal Check) >>\nendobj\n%%EOF\n"
        );

        $resp = $this->withHeaders($ctx['headers'])
            ->postJson("/api/v1/ocop/applications/{$ctx['app']->id}/evidences", [
                'title' => 'Kiểm thử Path Traversal',
                'evidence_type' => 'CERTIFICATE',
                'file' => $validPdf,
            ]);

        $resp->assertStatus(201);
        $evidence = EvidenceModel::with('currentVersion')->findOrFail($resp->json('data.id'));
        $fileRef = (string) $evidence->currentVersion->file_reference;
        $storedName = (string) $evidence->currentVersion->file_name;

        $this->assertStringStartsWith("evidences/{$ctx['app']->id}/", $fileRef);
        $this->assertStringNotContainsString('..', $fileRef);
        $this->assertStringNotContainsString('..', $storedName);
        $this->assertStringEndsWith('.pdf', $fileRef);

        // Tamper 1 byte on storage -> download stream must detect SHA-256 mismatch (409)
        Storage::disk('local')->put($fileRef, "%PDF-1.4\nTAMPERED_BYTE\n%%EOF\n");

        $downloadMeta = $this->withHeaders($ctx['headers'])
            ->getJson("/api/v1/ocop/evidences/{$evidence->id}/download")
            ->assertStatus(200);

        $signedUrl = (string) $downloadMeta->json('data.signed_url');
        $this->get($signedUrl)
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'EVIDENCE_CHECKSUM_MISMATCH');
    }

    public function test_rejects_spoofed_base64_farming_log_attachment(): void
    {
        $service = app(FarmingLogAttachmentService::class);
        $fakePngDataUrl = 'data:image/png;base64,'.base64_encode('<?php echo "not a png"; ?>');

        $this->expectException(DomainException::class);
        $service->parseAndValidateDataUrl($fakePngDataUrl);
    }

    // =========================================================================
    // GROUP B: INJECTION & EXPORT SAFETY (OWASP ASVS V5.2–V5.3 / WSTG-INPV)
    // =========================================================================

    public function test_sql_injection_probes_on_search_endpoints_never_error_or_leak_other_tenant(): void
    {
        $ctxA = $this->createCoopContext();
        $ctxB = $this->createCoopContext();

        $probes = [
            "' OR '1'='1",
            "1'; DROP TABLE members; --",
            "%') UNION SELECT NULL,NULL --",
        ];

        foreach ($probes as $probe) {
            $respMembers = $this->withHeaders($ctxA['headers'])
                ->getJson('/api/v1/members?search='.urlencode($probe));
            $respMembers->assertStatus(200);

            $respEvidences = $this->withHeaders($ctxA['headers'])
                ->getJson('/api/v1/ocop/evidences?search='.urlencode($probe));
            $respEvidences->assertStatus(200);

            // Ensure Coop B's data never leaks into Coop A's response
            $this->assertStringNotContainsString($ctxB['coop']->id, (string) $respMembers->getContent());
            $this->assertStringNotContainsString($ctxB['coop']->id, (string) $respEvidences->getContent());
        }
    }

    public function test_xss_payload_is_escaped_in_ocop_html_preview_and_pdf_render(): void
    {
        $ctx = $this->createCoopContext();
        $xssPayload = '<script>window.__xss=1</script><img src="http://169.254.169.254/latest/meta-data/">';

        $ctx['product']->update(['product_name' => $xssPayload]);
        $this->actingAs($ctx['user'], 'sanctum');

        $docService = app(OcopDocumentService::class);
        $previewHtml = $docService->getForm01PreviewHtml($ctx['app']->id);

        // Must not contain raw unescaped script tag
        $this->assertStringNotContainsString('<script>window.__xss=1</script>', $previewHtml);
        $this->assertStringContainsString('&lt;script&gt;', $previewHtml);

        // PDF render via Dompdf (isRemoteEnabled => false) completes safely and produces valid %PDF- bytes
        $exported = $docService->exportDossierArtifact($ctx['app']->id, 'FORM_01', 'pdf');
        $this->assertStringStartsWith('%PDF-', (string) $exported['content']);
    }

    public function test_backend_xlsx_export_neutralizes_formula_injection_and_sanitizes_filename_header(): void
    {
        $exporter = new OpenXmlSpreadsheetService;
        $headers = ['=HEADER_INJECT', 'Tên xã viên', 'Số tiền'];
        $rows = [
            ['=CMD|\' /C calc\'!A0', '+SUM(1,2)', 150000],
            ['@SUM(A1:A2)', '-2+3', -5000],
            ["\t=1+1", 'Nguyễn Văn An', 0],
        ];

        $xlsxPath = $exporter->generateXlsx('BaoCao', $headers, $rows);
        try {
            $zip = new ZipArchive;
            $this->assertTrue($zip->open($xlsxPath) === true);
            $sharedStrings = (string) $zip->getFromName('xl/sharedStrings.xml');
            $zip->close();

            // Decode XML entities to inspect actual spreadsheet cell text values
            $decodedSharedStrings = html_entity_decode($sharedStrings, ENT_QUOTES | ENT_XML1, 'UTF-8');

            // Every formula-prefixed string must be neutralized with leading single quote
            $this->assertStringContainsString("'=HEADER_INJECT", $decodedSharedStrings);
            $this->assertStringContainsString("'=CMD|", $decodedSharedStrings);
            $this->assertStringContainsString("'+SUM(1,2)", $decodedSharedStrings);
            $this->assertStringContainsString("'@SUM(A1:A2)", $decodedSharedStrings);
            $this->assertStringContainsString("'-2+3", $decodedSharedStrings);
            $this->assertStringContainsString("'\t=1+1", $decodedSharedStrings);
        } finally {
            @unlink($xlsxPath);
        }

        // Filename header injection defense
        $response = $exporter->downloadXlsx(
            "../../evil\"\r\nX-Injected: yes",
            'BaoCao',
            ['Cột'],
            [['Giá trị']]
        );

        $disposition = (string) $response->headers->get('Content-Disposition');
        $this->assertStringNotContainsString("\r", $disposition);
        $this->assertStringNotContainsString("\n", $disposition);
        $this->assertStringNotContainsString('..', $disposition);
        $this->assertStringEndsWith('.xlsx"', $disposition);
        $this->assertEquals('nosniff', $response->headers->get('X-Content-Type-Options'));
    }

    // =========================================================================
    // GROUP C: API TRUST BOUNDARY & MASS ASSIGNMENT (OWASP API1, API3, API5)
    // =========================================================================

    public function test_mass_assignment_cannot_override_cooperative_id_or_approve_dossier_directly(): void
    {
        $ctxA = $this->createCoopContext('HTX_OWNER');
        $ctxB = $this->createCoopContext('HTX_OWNER');

        // Attempt to tamper status to APPROVED and cooperative_id to Coop B on update
        $resp = $this->withHeaders($ctxA['headers'])
            ->putJson("/api/v1/ocop/applications/{$ctxA['app']->id}", [
                'cooperative_id' => $ctxB['coop']->id,
                'status' => 'APPROVED',
                'notes' => 'Cập nhật ghi chú hợp lệ',
            ]);

        $this->assertContains($resp->getStatusCode(), [200, 400, 403, 405, 422]);

        // Assert actual DB state remains strictly isolated to Coop A and still DRAFT (Principle B)
        $freshApp = OcopApplicationModel::withoutTenantScope()->findOrFail($ctxA['app']->id);
        $this->assertEquals($ctxA['coop']->id, $freshApp->cooperative_id);
        $this->assertEquals('DRAFT', $freshApp->status);
    }

    // =========================================================================
    // GROUP D: HARDENED OWASP ASVS V12 REGRESSIONS (ALL-XML XXE, CIRCULAR, POLYGLOT)
    // =========================================================================

    public function test_rejects_docx_with_xxe_hidden_in_secondary_xml_or_rels_entry(): void
    {
        $validator = new UploadedFileSecurityValidator;

        // XXE payload hidden in word/_rels/document.xml.rels (outside [Content_Types].xml & word/document.xml)
        $relsXxeEntries = $this->validDocxEntries();
        $relsXxeEntries['word/_rels/document.xml.rels'] = '<?xml version="1.0" encoding="UTF-8"?>'
            .'<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'
            .'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>';

        $relsDocx = $this->buildZipUpload('hidden_rels_xxe.docx', $relsXxeEntries);

        try {
            $validator->validateEvidenceFile($relsDocx);
            $this->fail('Expected ERR_DOCX_XXE_FORBIDDEN for XXE hidden in .rels entry');
        } catch (DomainException $e) {
            $this->assertSame('ERR_DOCX_XXE_FORBIDDEN', $e->getErrorCode());
        }

        // XXE payload hidden in word/styles.xml
        $stylesXxeEntries = $this->validDocxEntries();
        $stylesXxeEntries['word/styles.xml'] = '<?xml version="1.0" encoding="UTF-8"?>'
            .'<!DOCTYPE styles [<!ENTITY ext SYSTEM "http://127.0.0.1/ssrf">]>'
            .'<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>';

        $stylesDocx = $this->buildZipUpload('hidden_styles_xxe.docx', $stylesXxeEntries);

        try {
            $validator->validateEvidenceFile($stylesDocx);
            $this->fail('Expected ERR_DOCX_XXE_FORBIDDEN for XXE hidden in word/styles.xml');
        } catch (DomainException $e) {
            $this->assertSame('ERR_DOCX_XXE_FORBIDDEN', $e->getErrorCode());
        }
    }

    public function test_circular_document_validator_rejects_active_js_pdf_and_xxe_docx(): void
    {
        $validator = new UploadedFileSecurityValidator;

        $validPdf = UploadedFile::fake()->createWithContent(
            'TT75_2025.pdf',
            "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF"
        );
        $meta = $validator->validateCircularDocumentFile($validPdf);
        $this->assertSame('application/pdf', $meta['mime_type']);
        $this->assertSame('pdf', $meta['extension']);

        $jsPdf = UploadedFile::fake()->createWithContent(
            'evil_circular.pdf',
            "%PDF-1.4\n1 0 obj\n<< /Type /Action /S /JavaScript /JS (app.alert(1)) >>\nendobj\n%%EOF"
        );
        try {
            $validator->validateCircularDocumentFile($jsPdf);
            $this->fail('Expected ERR_UNSAFE_PDF_ACTIVE_CONTENT for JS-embedded circular PDF');
        } catch (DomainException $e) {
            $this->assertSame('ERR_UNSAFE_PDF_ACTIVE_CONTENT', $e->getErrorCode());
        }

        $xxeEntries = $this->validDocxEntries();
        $xxeEntries['docProps/core.xml'] = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a SYSTEM "file:///etc/hosts">]><core/>';
        $xxeDocx = $this->buildZipUpload('evil_circular.docx', $xxeEntries);

        try {
            $validator->validateCircularDocumentFile($xxeDocx);
            $this->fail('Expected ERR_DOCX_XXE_FORBIDDEN for XXE circular DOCX');
        } catch (DomainException $e) {
            $this->assertSame('ERR_DOCX_XXE_FORBIDDEN', $e->getErrorCode());
        }
    }

    public function test_farming_log_attachment_rejects_png_polyglot_with_embedded_php(): void
    {
        $service = new FarmingLogAttachmentService;

        // Valid minimal 1x1 PNG binary + trailing PHP polyglot tag
        $validPng = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
            true
        );
        $polyglotDataUrl = 'data:image/png;base64,'.base64_encode($validPng."\n<?php echo 'pwn'; ?>");

        try {
            $service->parseAndValidateDataUrl($polyglotDataUrl);
            $this->fail('Expected ERR_MALICIOUS_FILE_SIGNATURE for PNG polyglot containing <?php');
        } catch (DomainException $e) {
            $this->assertSame('ERR_MALICIOUS_FILE_SIGNATURE', $e->getErrorCode());
        }
    }
}
