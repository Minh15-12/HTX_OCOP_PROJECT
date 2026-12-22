<?php

namespace Tests\Feature\Ocop;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Application\Services\DocumentTemplateService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\SelfAssessmentModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Modules\Report\Application\Services\OcopDocumentService;
use Modules\Report\Infrastructure\Persistence\Models\GeneratedDocumentModel;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Settings;
use Tests\TestCase;

class OcopPhase4DocumentTemplateEngineTest extends TestCase
{
    public function test_custom_docx_template_uploads_detects_placeholders_and_renders_application_data(): void
    {
        $prevEscaping = Settings::isOutputEscapingEnabled();
        Settings::setOutputEscapingEnabled(true);
        $tplPath = tempnam(sys_get_temp_dir(), 'ocop_tpl_test_').'.docx';
        $renderedPath = tempnam(sys_get_temp_dir(), 'ocop_tpl_out_').'.docx';

        try {
            // Tạo file mẫu Word (.docx) chứa placeholder chuẩn + bảng lặp chỉ tiêu
            $phpWord = new PhpWord;
            $sec = $phpWord->addSection();
            $sec->addText('BIỂU MẪU TÙY BIẾN 2027 — ${version_code}');
            $sec->addText('Chủ thể: ${coop_name} | Sản phẩm: ${product_name} | Tổng điểm: ${total_score}');
            $sec->addText('Mã kiểm kê Carbon mở rộng: ${extra.carbon_code}');
            $tbl = $sec->addTable();
            $hdr = $tbl->addRow();
            $hdr->addCell()->addText('Mã');
            $hdr->addCell()->addText('Chỉ tiêu');
            $hdr->addCell()->addText('Điểm');
            $row = $tbl->addRow();
            $row->addCell()->addText('${indicator_code}');
            $row->addCell()->addText('${indicator_name}');
            $row->addCell()->addText('${self_score}');
            IOFactory::createWriter($phpWord, 'Word2007')->save($tplPath);

            $coop = CooperativeModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_code' => 'HTX_TPL_'.Str::random(4),
                'legal_name' => 'HTX Nông nghiệp Xanh Đà Lạt',
                'status' => 'ACTIVE',
            ]);
            $product = ProductModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coop->id,
                'product_code' => 'PRD_TPL_'.Str::random(4),
                'product_name' => 'Ớt chuông Hữu cơ Carbon Thấp',
                'category' => 'FRESH',
                'status' => 'ACTIVE',
            ]);
            $version = CriteriaVersionModel::create([
                'id' => (string) Str::uuid(),
                'version_code' => 'ESG-TPL-2027',
                'name' => 'Khung ESG 2027 có Mẫu biểu động',
                'effective_from' => '2027-01-01',
                'status' => 'DRAFT',
            ]);
            $g = CriteriaGroupModel::create(['id' => (string) Str::uuid(), 'criteria_version_id' => $version->id, 'code' => 'P1', 'name' => 'Trụ cột 1', 'display_order' => 1]);
            $c = CriterionModel::create(['id' => (string) Str::uuid(), 'criteria_group_id' => $g->id, 'code' => 'TC-1.1', 'name' => 'Pháp lý vùng trồng', 'max_score' => 100, 'display_order' => 1]);
            $ind1 = IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $c->id, 'code' => 'TC-1.1.1', 'name' => 'Mã số PUC xuất khẩu', 'max_score' => 60, 'display_order' => 1]);
            $ind2 = IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $c->id, 'code' => 'TC-1.1.2', 'name' => 'Kiểm dịch thực vật', 'max_score' => 40, 'display_order' => 2]);

            $uploaded = new UploadedFile($tplPath, 'mau_bieu_02_esg.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', null, true);
            $template = app(DocumentTemplateService::class)->uploadTemplate(
                versionId: $version->id,
                file: $uploaded,
                formType: 'FORM_02',
                name: 'Mẫu Biểu 02 Khung ESG 2027',
                templateVersion: 'ESG-FORM02-V1'
            );

            $this->assertSame('ACTIVE', $template->status);
            $this->assertContains('coop_name', $template->placeholder_schema['detected_variables']);
            $this->assertContains('indicator_code', $template->placeholder_schema['detected_variables']);

            $app = OcopApplicationModel::create([
                'id' => (string) Str::uuid(),
                'application_number' => 'HS-TPL-001',
                'cooperative_id' => $coop->id,
                'product_id' => $product->id,
                'criteria_version_id' => $version->id,
                'target_star' => 5,
                'extra_fields' => ['carbon_code' => 'VN-CB-2027-8899'],
                'status' => 'SELF_ASSESSING',
            ]);
            SelfAssessmentModel::create(['id' => (string) Str::uuid(), 'application_id' => $app->id, 'indicator_id' => $ind1->id, 'score' => 55.0, 'status' => 'COMPLETED']);
            SelfAssessmentModel::create(['id' => (string) Str::uuid(), 'application_id' => $app->id, 'indicator_id' => $ind2->id, 'score' => 36.0, 'status' => 'COMPLETED']);

            $exported = app(OcopDocumentService::class)->exportFormDocx($app->id, 'FORM_02');
            $this->assertSame('ESG-FORM02-V1', $exported['template_version']);
            $this->assertSame(64, strlen($exported['checksum']));

            file_put_contents($renderedPath, $exported['content']);
            $zip = new \ZipArchive;
            $this->assertTrue($zip->open($renderedPath) === true);
            $xml = (string) $zip->getFromName('word/document.xml');
            $zip->close();

            $this->assertStringContainsString('HTX Nông nghiệp Xanh Đà Lạt', $xml);
            $this->assertStringContainsString('Ớt chuông Hữu cơ Carbon Thấp', $xml);
            $this->assertStringContainsString('91.0', $xml);
            $this->assertStringContainsString('VN-CB-2027-8899', $xml);
            $this->assertStringContainsString('TC-1.1.1', $xml);
            $this->assertStringContainsString('TC-1.1.2', $xml);

            $docRecord = GeneratedDocumentModel::find($exported['document_id']);
            $this->assertNotNull($docRecord);
            $this->assertSame('ESG-FORM02-V1', $docRecord->template_version);
        } finally {
            Settings::setOutputEscapingEnabled($prevEscaping);
            @unlink($tplPath);
            @unlink($renderedPath);
        }
    }

    public function test_htx_owner_without_manage_permission_cannot_upload_document_template(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_RBAC_'.Str::random(4),
            'legal_name' => 'HTX Test RBAC Template',
            'status' => 'ACTIVE',
        ]);
        $role = RoleModel::firstOrCreate(['name' => 'HTX_OWNER'], ['id' => (string) Str::uuid(), 'code' => 'HTX_OWNER', 'display_name' => 'HTX_OWNER', 'description' => 'Owner']);
        $readPerm = PermissionModel::firstOrCreate(['code' => 'OCOP_CRITERIA.READ'], ['id' => (string) Str::uuid(), 'name' => 'OCOP_CRITERIA.READ', 'module' => 'OCOP']);
        $role->permissions()->sync([$readPerm->id]);

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'owner_tpl_'.Str::random(4),
            'email' => 'owner_tpl_'.Str::random(4).'@ocop.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Owner',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);
        $token = $user->createToken('test')->plainTextToken;

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'TPL-RBAC-'.Str::random(4),
            'name' => 'Bản nháp',
            'status' => 'DRAFT',
        ]);

        $res = $this->withHeaders(['Authorization' => "Bearer {$token}", 'Accept' => 'application/json'])
            ->postJson("/api/v1/ocop/criteria-versions/{$version->id}/document-templates", []);

        $res->assertStatus(403);
    }
}
