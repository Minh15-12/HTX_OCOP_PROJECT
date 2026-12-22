<?php

namespace Tests\Feature\Ocop;

use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Modules\Report\Application\Services\DashboardReportService;
use Tests\TestCase;

class OcopEvidenceVaultUpgradeTest extends TestCase
{
    use RefreshDatabase;

    private string $coopAId;

    private string $coopBId;

    private UserModel $ownerA;

    private UserModel $memberA;

    private UserModel $ownerB;

    private OcopApplicationModel $appA;

    private OcopApplicationModel $submittedAppA;

    private OcopApplicationModel $appB;

    private IndicatorModel $indicator;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');

        $this->coopAId = (string) Str::uuid();
        $this->coopBId = (string) Str::uuid();

        DB::table('cooperatives')->insert([
            [
                'id' => $this->coopAId,
                'cooperative_code' => 'HTX-A',
                'legal_name' => 'HTX A',
                'created_at' => now(),
                'updated_at' => now(),
            ],
            [
                'id' => $this->coopBId,
                'cooperative_code' => 'HTX-B',
                'legal_name' => 'HTX B',
                'created_at' => now(),
                'updated_at' => now(),
            ],
        ]);

        $this->ownerA = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopAId,
            'username' => 'owner_a',
            'full_name' => 'Owner A',
            'email' => 'owner_a@htx.vn',
            'password' => bcrypt('password'),
            'role' => 'HTX_OWNER',
            'status' => 'ACTIVE',
        ]);

        $this->memberA = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopAId,
            'username' => 'member_a',
            'full_name' => 'Member A',
            'email' => 'member_a@htx.vn',
            'password' => bcrypt('password'),
            'role' => 'HTX_MEMBER',
            'status' => 'ACTIVE',
        ]);

        $this->ownerB = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopBId,
            'username' => 'owner_b',
            'full_name' => 'Owner B',
            'email' => 'owner_b@htx.vn',
            'password' => bcrypt('password'),
            'status' => 'ACTIVE',
        ]);

        $ownerRole = RoleModel::firstOrCreate(['code' => 'HTX_OWNER'], ['id' => (string) Str::uuid(), 'name' => 'Chủ nhiệm HTX']);
        $memberRole = RoleModel::firstOrCreate(['code' => 'HTX_MEMBER'], ['id' => (string) Str::uuid(), 'name' => 'Xã viên']);
        $this->ownerA->roles()->attach($ownerRole->id);
        $this->memberA->roles()->attach($memberRole->id);
        $this->ownerB->roles()->attach($ownerRole->id);

        $productA = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopAId,
            'product_code' => 'SP-A',
            'product_name' => 'Sản phẩm A',
            'category' => 'Thực phẩm',
            'status' => 'ACTIVE',
        ]);

        $productB = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopBId,
            'product_code' => 'SP-B',
            'product_name' => 'Sản phẩm B',
            'category' => 'Thực phẩm',
            'status' => 'ACTIVE',
        ]);

        $criteriaVersion = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'QD148-2023',
            'name' => 'Bộ tiêu chí QĐ 148',
            'status' => 'ACTIVE',
        ]);

        $this->appA = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopAId,
            'product_id' => $productA->id,
            'criteria_version_id' => $criteriaVersion->id,
            'application_number' => 'OCOP-A-01',
            'target_star_rating' => 4,
            'status' => 'DRAFT',
            'submitted_year' => 2026,
            'created_by' => $this->ownerA->id,
        ]);

        $this->submittedAppA = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopAId,
            'product_id' => $productA->id,
            'criteria_version_id' => $criteriaVersion->id,
            'application_number' => 'OCOP-A-02',
            'target_star_rating' => 4,
            'status' => 'SUBMITTED',
            'submitted_year' => 2026,
            'created_by' => $this->ownerA->id,
        ]);

        $this->appB = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $this->coopBId,
            'product_id' => $productB->id,
            'criteria_version_id' => $criteriaVersion->id,
            'application_number' => 'OCOP-B-01',
            'target_star_rating' => 3,
            'status' => 'DRAFT',
            'submitted_year' => 2026,
            'created_by' => $this->ownerB->id,
        ]);

        $group = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $criteriaVersion->id,
            'code' => 'GRP-A',
            'name' => 'Phần A',
            'max_score' => 35,
            'sort_order' => 1,
        ]);

        $criterion = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $group->id,
            'code' => 'CRIT-01',
            'name' => 'Tiêu chí 1',
            'max_score' => 10,
            'sort_order' => 1,
        ]);

        $this->indicator = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $criterion->id,
            'code' => 'IND-01',
            'name' => 'Chỉ tiêu 1',
            'max_score' => 5,
            'sort_order' => 1,
        ]);
    }

    private function makeValidPdf(string $name = 'doc.pdf'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent(
            $name,
            "%PDF-1.4\n1 0 obj\n<< /Title (HTX OCOP Vault Evidence) >>\nendobj\n%%EOF\n"
        );
    }

    public function test_standalone_vault_upload_and_attach_to_dossier(): void
    {
        $file = $this->makeValidPdf('vietgap.pdf');
        $validTo = Carbon::today()->addDays(15)->toDateString();

        $res = $this->actingAs($this->ownerA)->postJson('/api/v1/ocop/evidences', [
            'title' => 'Giấy chứng nhận VietGAP 2026',
            'evidence_type' => 'CERTIFICATE',
            'source_type' => 'FILE_UPLOAD',
            'valid_from' => Carbon::today()->subDays(10)->toDateString(),
            'valid_to' => $validTo,
            'file' => $file,
        ]);

        $res->assertStatus(201);
        $vaultId = $res->json('data.id');
        $this->assertTrue($res->json('data.is_shared_vault'));
        $this->assertEquals('EXPIRING_SOON', $res->json('data.expiry_status'));

        // Attach to DRAFT dossier
        $attachRes = $this->actingAs($this->ownerA)->postJson("/api/v1/ocop/applications/{$this->appA->id}/evidences/attach", [
            'evidence_id' => $vaultId,
            'indicator_id' => $this->indicator->id,
        ]);

        $attachRes->assertStatus(201);
        $this->assertEquals($vaultId, $attachRes->json('data.source_evidence_id'));
        $this->assertEquals($this->appA->id, $attachRes->json('data.application_id'));

        // Cannot attach to SUBMITTED dossier
        $lockedRes = $this->actingAs($this->ownerA)->postJson("/api/v1/ocop/applications/{$this->submittedAppA->id}/evidences/attach", [
            'evidence_id' => $vaultId,
        ]);
        $lockedRes->assertStatus(400);
    }

    public function test_reject_with_reason_and_replace_version_lifecycle(): void
    {
        $file1 = $this->makeValidPdf('doc_v1.pdf');
        $upload = $this->actingAs($this->ownerA)->postJson("/api/v1/ocop/applications/{$this->appA->id}/evidences", [
            'title' => 'Phiếu kiểm nghiệm',
            'evidence_type' => 'LAB_REPORT',
            'source_type' => 'FILE_UPLOAD',
            'file' => $file1,
        ]);
        $upload->assertStatus(201);
        $evidenceId = $upload->json('data.id');

        // Reject with reason
        $rejectRes = $this->actingAs($this->ownerA)->postJson("/api/v1/ocop/evidences/{$evidenceId}/verify", [
            'status' => 'REJECTED',
            'reason' => 'Thiếu dấu mộc đỏ của đơn vị kiểm nghiệm',
        ]);
        $rejectRes->assertStatus(200);
        $this->assertEquals('REJECTED', $rejectRes->json('data.status'));
        $this->assertEquals('Thiếu dấu mộc đỏ của đơn vị kiểm nghiệm', $rejectRes->json('data.rejection_reason'));

        // Replace version -> old version becomes SUPERSEDED/REJECTED, new version ACTIVE, evidence ACTIVE
        $file2 = $this->makeValidPdf('doc_v2.pdf');
        $replaceRes = $this->actingAs($this->ownerA)->postJson("/api/v1/ocop/evidences/{$evidenceId}/versions", [
            'replacement_reason' => 'Đã bổ sung bản có dấu mộc đỏ',
            'file' => $file2,
        ]);
        $replaceRes->assertStatus(201);
        $this->assertEquals('ACTIVE', $replaceRes->json('data.status'));
        $this->assertNull($replaceRes->json('data.rejection_reason'));
        $this->assertCount(2, $replaceRes->json('data.versions'));
    }

    public function test_tenant_isolation_and_rbac_enforcement(): void
    {
        $fileB = $this->makeValidPdf('b.pdf');
        $resB = $this->actingAs($this->ownerB)->postJson('/api/v1/ocop/evidences', [
            'title' => 'Tài liệu HTX B',
            'evidence_type' => 'LEGAL_DOCUMENT',
            'source_type' => 'FILE_UPLOAD',
            'file' => $fileB,
        ]);
        $resB->assertStatus(201);

        // Owner A should NOT see HTX B's evidence in index
        $indexA = $this->actingAs($this->ownerA)->getJson('/api/v1/ocop/evidences');
        $indexA->assertStatus(200);
        $idsA = collect($indexA->json('data'))->pluck('id')->all();
        $this->assertNotContains($resB->json('data.id'), $idsA);

        // Owner A should get 403 when listing HTX B's application evidences
        $this->actingAs($this->ownerA)
            ->getJson("/api/v1/ocop/applications/{$this->appB->id}/evidences")
            ->assertStatus(403);

        // Member A cannot upload (403)
        $this->actingAs($this->memberA)->postJson('/api/v1/ocop/evidences', [
            'title' => 'Member upload',
            'evidence_type' => 'LEGAL_DOCUMENT',
            'source_type' => 'FILE_UPLOAD',
            'file' => $this->makeValidPdf('m.pdf'),
        ])->assertStatus(403);
    }

    public function test_dashboard_report_excludes_rejected_evidences(): void
    {
        $file = $this->makeValidPdf('cert.pdf');
        $upload = $this->actingAs($this->ownerA)->postJson("/api/v1/ocop/applications/{$this->appA->id}/evidences", [
            'title' => 'Chứng nhận bị từ chối',
            'evidence_type' => 'CERTIFICATE',
            'source_type' => 'MANUAL_UPLOAD',
            'indicator_id' => $this->indicator->id,
            'file' => $file,
        ]);
        $upload->assertStatus(201);
        $evidenceId = $upload->json('data.id');

        $this->actingAs($this->ownerA)->postJson("/api/v1/ocop/evidences/{$evidenceId}/verify", [
            'status' => 'REJECTED',
            'reason' => 'Không hợp lệ',
        ])->assertStatus(200);

        $report = app(DashboardReportService::class)->getOcopReadiness($this->appA->id);
        $this->assertEquals(0, $report['progress']['evidence_linked_indicators']);
        $this->assertEquals(1, $report['progress']['rejected_evidences_count']);
    }

    public function test_policy_agnostic_summary_dynamic_checklist_metadata_drift_and_version_renewal(): void
    {
        // 1. Upload vault evidence with semantic_tag, legal_reference (outdated TT 24/2017) & custom JSONB metadata
        $upload = $this->actingAs($this->ownerA)->post('/api/v1/ocop/evidences', [
            'title' => 'Báo cáo tài chính năm 2024 theo TT 24/2017/TT-BTC',
            'evidence_type' => 'ACCOUNTING_RECORD',
            'semantic_tag' => 'ACCOUNTING_REPORT',
            'legal_reference' => 'TT 24/2017/TT-BTC',
            'metadata' => json_encode(['fiscal_year' => '2024', 'document_number' => 'BCTC-2024']),
            'valid_from' => '2024-01-01',
            'valid_to' => Carbon::today()->addDays(10)->toDateString(),
            'file' => $this->makeValidPdf('bctc2024.pdf'),
        ], ['Accept' => 'application/json']);

        $upload->assertStatus(201);
        $evidenceId = $upload->json('data.id');
        $upload->assertJsonPath('data.semantic_tag', 'ACCOUNTING_REPORT');
        $upload->assertJsonPath('data.legal_reference', 'TT 24/2017/TT-BTC');
        $upload->assertJsonPath('data.metadata.fiscal_year', '2024');
        $upload->assertJsonPath('data.uploaded_by_name', 'Owner A');

        // 2. Summary returns default 14-item checklist, detects regulatory drift & expiring status
        $summaryResp = $this->actingAs($this->ownerA)->getJson('/api/v1/ocop/evidences/summary');
        $summaryResp->assertStatus(200);
        $summaryResp->assertJsonPath('data.stats.checklist_total_items', 14);
        $summaryResp->assertJsonPath('data.stats.vault_count', 1);
        $summaryResp->assertJsonPath('data.stats.expiring_soon_count', 1);
        $summaryResp->assertJsonPath('data.stats.drift_alert_count', 1);

        // 3. Replace version with updated validity dates & new legal_reference (TT 71/2024/TT-BTC)
        $newValidTo = Carbon::today()->addYear()->toDateString();
        $replaceResp = $this->actingAs($this->ownerA)->post("/api/v1/ocop/evidences/{$evidenceId}/versions", [
            'file' => $this->makeValidPdf('bctc2025.pdf'),
            'replacement_reason' => 'Cập nhật BCTC theo Thông tư 71/2024/TT-BTC',
            'valid_from' => Carbon::today()->toDateString(),
            'valid_to' => $newValidTo,
            'legal_reference' => 'TT 71/2024/TT-BTC',
        ], ['Accept' => 'application/json']);
        $replaceResp->assertStatus(201);
        $replaceResp->assertJsonPath('data.valid_to', $newValidTo);
        $replaceResp->assertJsonPath('data.legal_reference', 'TT 71/2024/TT-BTC');

        // 4. Multi-tenant isolation (H2): HTX_OWNER cannot mutate global criteria version schema (403)
        $versionId = $this->appA->criteria_version_id;
        $schemaPayload = [
            'items' => [
                [
                    'code' => 'MC_NEW_01_ACCOUNTING',
                    'stt' => 1,
                    'label' => 'Hồ sơ kế toán chuẩn mới (TT 71/2024)',
                    'group' => 'LEGAL',
                    'mandatory_level' => 'REQUIRED',
                    'required_semantic_tags' => ['ACCOUNTING_REPORT'],
                ],
                [
                    'code' => 'MC_NEW_02_CARBON',
                    'stt' => 2,
                    'label' => 'Chứng nhận Tín chỉ Carbon / ESG (Nghị định mới)',
                    'group' => 'PROCESS',
                    'mandatory_level' => 'REQUIRED',
                    'required_semantic_tags' => ['CARBON_ESG_CERT'],
                    'extra_fields_schema' => [
                        ['key' => 'carbon_credit_id', 'label' => 'Mã tín chỉ Carbon', 'type' => 'text', 'required' => true],
                    ],
                ],
            ],
        ];
        $this->actingAs($this->ownerA)->putJson(
            "/api/v1/ocop/criteria-versions/{$versionId}/evidence-checklist-schema",
            $schemaPayload
        )->assertStatus(403);

        // Global CRITERIA_ADMIN configures a custom decree checklist schema without code changes
        $readEvPerm = PermissionModel::firstOrCreate(
            ['code' => 'OCOP_EVIDENCE.READ'],
            ['id' => (string) Str::uuid(), 'name' => 'OCOP_EVIDENCE.READ', 'module' => 'OCOP']
        );
        $this->ownerA->roles()->first()?->permissions()->syncWithoutDetaching([$readEvPerm->id]);
        $this->ownerA->unsetRelation('roles');

        $criteriaAdminRole = RoleModel::firstOrCreate(
            ['code' => 'CRITERIA_ADMIN'],
            ['id' => (string) Str::uuid(), 'name' => 'Quản trị Bộ tiêu chí OCOP']
        );
        $managePerm = PermissionModel::firstOrCreate(
            ['code' => 'OCOP_CRITERIA.MANAGE'],
            ['id' => (string) Str::uuid(), 'name' => 'OCOP_CRITERIA.MANAGE', 'module' => 'OCOP']
        );
        $criteriaAdminRole->permissions()->syncWithoutDetaching([$managePerm->id]);
        $criteriaAdmin = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'criteria_admin_vault_'.Str::random(4),
            'email' => 'criteria_vault_'.Str::random(4).'@test.local',
            'password' => bcrypt('password123'),
            'full_name' => 'Quản trị Tiêu chí',
            'cooperative_id' => null,
            'status' => 'ACTIVE',
        ]);
        $criteriaAdmin->roles()->attach($criteriaAdminRole->id);

        $schemaResp = $this->actingAs($criteriaAdmin, 'sanctum')->putJson(
            "/api/v1/ocop/criteria-versions/{$versionId}/evidence-checklist-schema",
            $schemaPayload
        );
        $schemaResp->assertStatus(200);

        // Summary immediately adapts to the 2-item decree schema & matches existing ACCOUNTING_REPORT evidence by semantic_tag
        auth()->forgetGuards();
        $customSummary = $this->actingAs($this->ownerA)
            ->getJson("/api/v1/ocop/evidences/summary?criteria_version_id={$versionId}");
        $customSummary->assertStatus(200);
        $customSummary->assertJsonPath('data.stats.checklist_total_items', 2);
        $customSummary->assertJsonPath('data.stats.checklist_covered_items', 1);
        $customSummary->assertJsonPath('data.criteria_version.is_custom_schema', true);
        $customSummary->assertJsonPath('data.checklist_matrix.0.code', 'MC_NEW_01_ACCOUNTING');
        $customSummary->assertJsonPath('data.checklist_matrix.0.matched_count', 1);
        $customSummary->assertJsonPath('data.checklist_matrix.1.code', 'MC_NEW_02_CARBON');
        $customSummary->assertJsonPath('data.checklist_matrix.1.status', 'MISSING');

        // 5. Cross-tenant isolation on summary?application_id (Tenant Global Scope returns 404 or explicit guard 403)
        $crossTenantResp = $this->actingAs($this->ownerA)
            ->getJson("/api/v1/ocop/evidences/summary?application_id={$this->appB->id}");
        $this->assertTrue(in_array($crossTenantResp->status(), [403, 404], true));
    }
}
