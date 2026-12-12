<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Audit\Application\Services\AuditQueryService;
use Modules\Audit\Application\Services\AuditService;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\LandContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\DebtSettlementModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;
use Modules\Notification\Application\Jobs\CheckLowStockInventoryJob;
use Modules\Notification\Application\Services\SystemNotificationGeneratorService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CouncilLevelModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluationSessionModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluatorAssignmentModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\FinalDecisionModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Modules\Report\Application\Services\OcopDocumentService;
use Modules\Report\Infrastructure\Persistence\Models\GeneratedDocumentModel;
use Tests\TestCase;
use ZipArchive;

class Batch1SecurityAndTenantHardeningTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->artisan('db:seed', ['--class' => 'SystemReferenceSeeder']);
    }

    private function asHeaders(array $headers): static
    {
        $this->flushHeaders();
        auth()->forgetGuards();
        app(TenantContext::class)->setCooperativeId(null);

        return $this->withHeaders($headers);
    }

    private function asGuest(): static
    {
        $this->flushHeaders();
        auth()->forgetGuards();
        app(TenantContext::class)->setCooperativeId(null);

        return $this;
    }

    private function createCoopUser(string $roleCode, ?CooperativeModel $coop = null, string $status = 'ACTIVE'): array
    {
        $coop = $coop ?: CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-B1-'.Str::random(5),
            'legal_name' => 'HTX Bảo Mật Đợt 1 '.Str::random(4),
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::where('code', $roleCode)->firstOrFail();

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'b1_'.strtolower($roleCode).'_'.Str::random(5),
            'email' => 'b1_'.Str::random(6).'@htxtest.vn',
            'password' => Hash::make('Password123!'),
            'full_name' => 'Batch1 '.$roleCode,
            'cooperative_id' => $roleCode === 'SYSTEM_ADMIN' ? null : $coop->id,
            'status' => $status,
        ]);
        $user->roles()->attach($role->id);
        $token = $user->createToken('test')->plainTextToken;

        return [
            'coop' => $coop,
            'user' => $user,
            'role' => $role,
            'token' => $token,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    public function test_crit01_and_crit02_block_privilege_escalation_council_takeover_and_inactive_tokens(): void
    {
        $owner = $this->createCoopUser('HTX_OWNER');
        $coop = $owner['coop'];
        $memberUser = $this->createCoopUser('HTX_MEMBER', $coop);

        // Council user mistakenly sharing cooperative_id (mirrors UserSeeder scenario)
        $evaluatorRole = RoleModel::where('code', 'EVALUATOR')->firstOrFail();
        $evaluator = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'eval_'.Str::random(5),
            'email' => 'eval_'.Str::random(5).'@ocop.gov.vn',
            'password' => Hash::make('OriginalCouncilPass123!'),
            'full_name' => 'Giám khảo Hội đồng',
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $evaluator->roles()->attach($evaluatorRole->id);
        $originalHash = $evaluator->password;

        // 1. HTX_OWNER cannot create users with global or council roles
        foreach (['AUDITOR', 'AUTHORITY', 'CRITERIA_ADMIN', 'EVALUATOR', 'COUNCIL_CHAIR'] as $forbiddenRole) {
            $resp = $this->asHeaders($owner['headers'])->postJson('/api/v1/users', [
                'username' => 'esc_'.strtolower($forbiddenRole).'_'.Str::random(4),
                'email' => 'esc_'.Str::random(5).'@htxtest.vn',
                'password' => 'StrongPass123!',
                'full_name' => 'Escalation Attempt',
                'role_code' => $forbiddenRole,
            ]);
            $resp->assertStatus(403)
                ->assertJsonPath('error.code', 'FORBIDDEN_PRIVILEGE_ESCALATION');
        }

        // 2. HTX_OWNER cannot upgrade an existing member to AUDITOR
        $this->asHeaders($owner['headers'])
            ->putJson("/api/v1/users/{$memberUser['user']->id}", [
                'role_code' => 'AUDITOR',
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'FORBIDDEN_PRIVILEGE_ESCALATION');

        // 3. HTX_OWNER cannot lock or reset password of an EVALUATOR
        $this->asHeaders($owner['headers'])
            ->patchJson("/api/v1/users/{$evaluator->id}/status")
            ->assertStatus(403);

        $this->asHeaders($owner['headers'])
            ->postJson("/api/v1/users/{$evaluator->id}/reset-password")
            ->assertStatus(403);

        $this->assertSame($originalHash, $evaluator->fresh()->password);

        // 4. Legitimate password reset of HTX_MEMBER succeeds with no-store cache headers
        $resetResp = $this->asHeaders($owner['headers'])
            ->postJson("/api/v1/users/{$memberUser['user']->id}/reset-password");
        $resetResp->assertStatus(200);
        $this->assertStringContainsString('no-store', (string) $resetResp->headers->get('Cache-Control'));

        // 5. Locked user with pre-existing Sanctum token is rejected by EnforceTenantScope
        $lockedUser = $this->createCoopUser('HTX_STAFF', $coop, 'LOCKED');
        $this->asHeaders($lockedUser['headers'])
            ->getJson('/api/v1/members')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'ACCOUNT_INACTIVE');
    }

    public function test_crit03_land_contribution_cross_tenant_idor_is_blocked_fail_closed(): void
    {
        $ownerA = $this->createCoopUser('HTX_OWNER');
        $ownerB = $this->createCoopUser('HTX_OWNER');

        $memberB = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ownerB['coop']->id,
            'member_code' => 'XV-B-01',
            'identity_information' => ['full_name' => 'Xã viên B'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);

        $capitalB = CapitalContributionModel::create([
            'id' => (string) Str::uuid(),
            'member_id' => $memberB->id,
            'contribution_type' => 'LAND',
            'amount' => 50000000,
            'transaction_date' => '2026-01-15',
            'status' => 'PAID',
        ]);

        $landB = LandContributionModel::create([
            'id' => (string) Str::uuid(),
            'contribution_id' => $capitalB->id,
            'land_certificate_no' => 'SD-COOP-B-999',
            'plot_number' => '12',
            'map_sheet_number' => '34',
            'land_area_sqm' => 2500,
            'land_use_type' => 'CLN',
            'appraised_unit_price' => 20000,
            'total_land_value' => 50000000,
            'cadastral_status' => 'PENDING',
        ]);

        $this->asHeaders($ownerA['headers'])
            ->getJson("/api/v1/land-contributions/{$landB->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])
            ->deleteJson("/api/v1/land-contributions/{$landB->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        // Verify DB integrity: Coop B records untouched
        $this->assertDatabaseHas('land_contributions', [
            'id' => $landB->id,
            'cadastral_status' => 'PENDING',
        ]);
        $this->assertDatabaseHas('capital_contributions', [
            'id' => $capitalB->id,
            'status' => 'PAID',
        ]);
    }

    public function test_crit04_ocop_evaluation_tenant_isolation_and_scores_index_fixed(): void
    {
        $chairA = $this->createCoopUser('COUNCIL_CHAIR');
        $ownerB = $this->createCoopUser('HTX_OWNER');
        $memberB = $this->createCoopUser('HTX_MEMBER', $ownerB['coop']);
        $evaluatorB = $this->createCoopUser('EVALUATOR', $ownerB['coop']);

        $version = CriteriaVersionModel::first() ?: CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'QD1489-TEST',
            'name' => 'QĐ 1489 Test',
            'status' => 'PUBLISHED',
        ]);

        $councilLevel = CouncilLevelModel::first() ?: CouncilLevelModel::create([
            'id' => (string) Str::uuid(),
            'code' => 'PROVINCIAL',
            'name' => 'Hội đồng Cấp Tỉnh',
            'level_order' => 1,
        ]);

        $productB = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ownerB['coop']->id,
            'product_code' => 'SP-B-01',
            'product_name' => 'Trà Shan Tuyết B',
            'category' => 'BEVERAGE',
            'status' => 'ACTIVE',
        ]);

        $appB = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ownerB['coop']->id,
            'product_id' => $productB->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'OCOP-B-'.Str::random(4),
            'status' => 'SUBMITTED',
        ]);

        $sessionB = EvaluationSessionModel::create([
            'id' => (string) Str::uuid(),
            'application_id' => $appB->id,
            'council_level_id' => $councilLevel->id,
            'session_code' => 'SES-B-'.Str::random(4),
            'evaluation_date' => '2026-05-01',
            'status' => 'OPEN',
        ]);

        EvaluatorAssignmentModel::create([
            'id' => (string) Str::uuid(),
            'evaluation_session_id' => $sessionB->id,
            'evaluator_id' => $evaluatorB['user']->id,
            'role_in_council' => 'MEMBER',
            'status' => 'ASSIGNED',
        ]);

        FinalDecisionModel::create([
            'id' => (string) Str::uuid(),
            'application_id' => $appB->id,
            'council_level_id' => $councilLevel->id,
            'decision_number' => 'QD-B-01',
            'decision_date' => '2026-05-15',
            'final_classification' => '4_STAR',
            'status' => 'APPROVED',
        ]);

        // Cross-tenant list/show blocked even for a user with OCOP_EVALUATION.READ & OCOP_DECISION.READ
        $listSessionsA = $this->asHeaders($chairA['headers'])
            ->getJson('/api/v1/ocop/evaluation-sessions')
            ->assertStatus(200);
        $this->assertNotContains($sessionB->id, collect($listSessionsA->json('data'))->pluck('id')->all());

        $this->asHeaders($chairA['headers'])
            ->getJson("/api/v1/ocop/evaluation-sessions/{$sessionB->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $listDecisionsA = $this->asHeaders($chairA['headers'])
            ->getJson('/api/v1/ocop/decisions')
            ->assertStatus(200);
        $this->assertNotContains($appB->id, collect($listDecisionsA->json('data'))->pluck('application_id')->all());

        $this->asHeaders($chairA['headers'])
            ->getJson("/api/v1/ocop/applications/{$appB->id}/decision")
            ->assertStatus(403);

        // EvaluatorScoreController::index no longer throws TypeError 500; blocks HTX_MEMBER and allows EVALUATOR
        $this->asHeaders($memberB['headers'])
            ->getJson("/api/v1/ocop/evaluation-sessions/{$sessionB->id}/scores")
            ->assertStatus(403);

        $this->asHeaders($evaluatorB['headers'])
            ->getJson("/api/v1/ocop/evaluation-sessions/{$sessionB->id}/scores")
            ->assertStatus(200);
    }

    public function test_crit05_and_crit20_evidence_authz_checksum_and_strict_ocop_submit(): void
    {
        Storage::fake('local');

        $ownerA = $this->createCoopUser('HTX_OWNER');
        $coopA = $ownerA['coop'];
        $directorA = $this->createCoopUser('HTX_DIRECTOR', $coopA);
        $preparerA = $this->createCoopUser('OCOP_PREPARER', $coopA);
        $memberA = $this->createCoopUser('HTX_MEMBER', $coopA);
        $storekeeperA = $this->createCoopUser('STOREKEEPER', $coopA);

        // User with 0 roles (tests fail-closed guard)
        $noRoleUser = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'norole_'.Str::random(5),
            'email' => 'norole_'.Str::random(5).'@htxtest.vn',
            'password' => Hash::make('Password123!'),
            'full_name' => 'No Role User',
            'cooperative_id' => $coopA->id,
            'status' => 'ACTIVE',
        ]);
        $noRoleHeaders = [
            'Authorization' => 'Bearer '.$noRoleUser->createToken('test')->plainTextToken,
            'Accept' => 'application/json',
        ];

        $ownerB = $this->createCoopUser('HTX_OWNER');

        $version = CriteriaVersionModel::first() ?: CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'QD1489-EV',
            'name' => 'QĐ 1489 EV',
            'status' => 'PUBLISHED',
        ]);

        $productA = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_code' => 'SP-A-EV',
            'product_name' => 'Ớt Chuông A',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);
        $appA = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_id' => $productA->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'OCOP-A-'.Str::random(4),
            'status' => 'READY_FOR_SUBMISSION',
        ]);

        $productB = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ownerB['coop']->id,
            'product_code' => 'SP-B-EV',
            'product_name' => 'Ớt Chuông B',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);
        $appB = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ownerB['coop']->id,
            'product_id' => $productB->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'OCOP-B-'.Str::random(4),
            'status' => 'DRAFT',
        ]);

        $filePath = "evidences/{$coopA->id}/test_cert.pdf";
        Storage::disk('local')->put($filePath, 'ORIGINAL_CERT_CONTENT');
        $evA = EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'application_id' => $appA->id,
            'title' => 'Giấy chứng nhận VietGAP',
            'evidence_type' => 'VIETGAP',
            'status' => 'ACTIVE',
        ]);
        $verA = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $evA->id,
            'version_number' => 1,
            'file_name' => 'test_cert.pdf',
            'file_reference' => $filePath,
            'file_size' => strlen('ORIGINAL_CERT_CONTENT'),
            'mime_type' => 'application/pdf',
            'checksum' => hash('sha256', 'ORIGINAL_CERT_CONTENT'),
            'uploaded_by' => $ownerA['user']->id,
            'uploaded_at' => now(),
            'status' => 'ACTIVE',
        ]);
        $evA->update(['current_version_id' => $verA->id]);

        $evB = EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $ownerB['coop']->id,
            'application_id' => $appB->id,
            'title' => 'Minh chứng HTX B',
            'evidence_type' => 'VIETGAP',
            'status' => 'ACTIVE',
        ]);

        // 1. Unauthorized roles (HTX_MEMBER, STOREKEEPER, 0-role) blocked from evidence endpoints
        foreach ([$memberA['headers'], $storekeeperA['headers'], $noRoleHeaders] as $unauthHeaders) {
            $this->asHeaders($unauthHeaders)->getJson('/api/v1/ocop/evidences')->assertStatus(403);
            $this->asHeaders($unauthHeaders)->getJson("/api/v1/ocop/evidences/{$evA->id}")->assertStatus(403);
            $this->asHeaders($unauthHeaders)->getJson("/api/v1/ocop/evidences/{$evA->id}/download")->assertStatus(403);
            $this->asHeaders($unauthHeaders)->postJson("/api/v1/ocop/applications/{$appA->id}/extract-evidence", [
                'source_type' => 'MEMBER_CHAIN',
            ])->assertStatus(403);
        }

        // 2. SHA-256 tamper detection on signed file-stream
        Storage::disk('local')->put($filePath, 'TAMPERED_CONTENT_ATTACK');
        $signedUrl = URL::temporarySignedRoute('api.ocop.evidences.file-stream', now()->addMinutes(5), ['id' => $evA->id]);
        $this->asGuest()->get($signedUrl)->assertStatus(409);

        // 3. Strict legal submit: HTX_DIRECTOR & OCOP_PREPARER blocked
        $this->asHeaders($directorA['headers'])
            ->postJson("/api/v1/ocop/applications/{$appA->id}/submit")
            ->assertStatus(403);

        $this->asHeaders($preparerA['headers'])
            ->postJson("/api/v1/ocop/applications/{$appA->id}/submit")
            ->assertStatus(403);

        // 4. Cross-tenant commune_evidence_id blocked on application update
        $appADraft = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_id' => $productA->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'OCOP-AD-'.Str::random(4),
            'status' => 'DRAFT',
        ]);
        $this->asHeaders($ownerA['headers'])
            ->patchJson("/api/v1/ocop/applications/{$appADraft->id}", [
                'commune_evidence_id' => $evB->id,
            ])
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');
    }

    public function test_crit06_document_download_fail_closed_and_zip_slip_prevented(): void
    {
        Storage::fake('local');

        $ownerA = $this->createCoopUser('HTX_OWNER');
        $coopA = $ownerA['coop'];

        // 1. Orphan/unmapped document fails closed with 403 for tenant user
        Storage::disk('local')->put('documents/orphan.pdf', 'SECRET');
        $orphanDoc = GeneratedDocumentModel::create([
            'id' => (string) Str::uuid(),
            'source_entity_type' => 'UNKNOWN_ORPHAN_ENTITY',
            'source_entity_id' => (string) Str::uuid(),
            'document_type' => 'PDF',
            'template_version' => 'v1',
            'source_data_version' => 'v1',
            'file_reference' => 'documents/orphan.pdf',
            'checksum' => hash('sha256', 'SECRET'),
            'generated_at' => now(),
        ]);

        $this->asHeaders($ownerA['headers'])
            ->get("/api/v1/documents/{$orphanDoc->id}/download")
            ->assertStatus(403);

        // 2. ZIP Slip traversal & filename collision handling in exportDossierArtifact
        $version = CriteriaVersionModel::first() ?: CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'QD1489-ZIP',
            'name' => 'QĐ 1489 ZIP',
            'status' => 'PUBLISHED',
        ]);
        $productA = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_code' => 'SP-ZIP-01',
            'product_name' => 'Sản phẩm ZIP An Toàn',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);
        $appA = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_id' => $productA->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'OCOP-ZIP-01',
            'status' => 'DRAFT',
        ]);

        Storage::disk('local')->put('evidences/slip1.txt', 'FILE_ONE');
        Storage::disk('local')->put('evidences/slip2.txt', 'FILE_TWO');

        $ev1 = EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'application_id' => $appA->id,
            'title' => 'Slip 1',
            'evidence_type' => 'OTHER',
            'status' => 'ACTIVE',
        ]);
        $ver1 = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $ev1->id,
            'version_number' => 1,
            'file_name' => '../../evil.txt',
            'file_reference' => 'evidences/slip1.txt',
            'file_size' => 8,
            'mime_type' => 'text/plain',
            'checksum' => hash('sha256', 'FILE_ONE'),
            'uploaded_by' => $ownerA['user']->id,
            'uploaded_at' => now(),
            'status' => 'ACTIVE',
        ]);
        $ev1->update(['current_version_id' => $ver1->id]);

        $ev2 = EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'application_id' => $appA->id,
            'title' => 'Slip 2',
            'evidence_type' => 'OTHER',
            'status' => 'ACTIVE',
        ]);
        $ver2 = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $ev2->id,
            'version_number' => 1,
            'file_name' => '../evil.txt',
            'file_reference' => 'evidences/slip2.txt',
            'file_size' => 8,
            'mime_type' => 'text/plain',
            'checksum' => hash('sha256', 'FILE_TWO'),
            'uploaded_by' => $ownerA['user']->id,
            'uploaded_at' => now(),
            'status' => 'ACTIVE',
        ]);
        $ev2->update(['current_version_id' => $ver2->id]);

        app(TenantContext::class)->setCooperativeId($coopA->id);
        $docService = app(OcopDocumentService::class);
        $exported = $docService->exportDossierArtifact($appA->id, 'FULL_BUNDLE', 'zip');

        $tmpZip = tempnam(sys_get_temp_dir(), 'test_zip_');
        file_put_contents($tmpZip, $exported['content']);
        $zip = new ZipArchive;
        $this->assertTrue($zip->open($tmpZip) === true);

        $entries = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $entryName = $zip->getNameIndex($i);
            $this->assertStringNotContainsString('..', $entryName);
            $this->assertFalse(str_starts_with($entryName, '/'));
            $entries[] = $entryName;
        }
        $zip->close();
        @unlink($tmpZip);

        $evidenceEntries = array_values(array_filter($entries, fn ($e) => str_starts_with($e, 'Minh_Chung/')));
        $this->assertCount(2, $evidenceEntries);
    }

    public function test_crit07_and_maj_b05_notification_isolation_low_stock_job_and_debt_settlement_scope(): void
    {
        $ownerA = $this->createCoopUser('HTX_OWNER');
        $coopA = $ownerA['coop'];
        $memberA = $this->createCoopUser('HTX_MEMBER', $coopA);
        $lockedAccountantA = $this->createCoopUser('ACCOUNTANT', $coopA, 'LOCKED');

        $ownerB = $this->createCoopUser('HTX_OWNER');
        $coopB = $ownerB['coop'];

        // Overdue receivable ONLY in Coop A
        ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'debt_code' => 'CN-A-OVERDUE-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_name' => 'Xã viên A Nợ Quá Hạn',
            'original_amount' => 5000000,
            'outstanding_amount' => 5000000,
            'due_date' => now()->subDays(10)->toDateString(),
            'status' => 'OPEN',
        ]);

        // Run global notification sweep (cooperativeId = null)
        app(TenantContext::class)->setCooperativeId(null);
        app(SystemNotificationGeneratorService::class)->generateNotifications(null);

        $this->assertGreaterThan(0, $ownerA['user']->notifications()->count());
        $this->assertSame(0, $memberA['user']->notifications()->count());
        $this->assertSame(0, $lockedAccountantA['user']->notifications()->count());
        $this->assertSame(0, $ownerB['user']->notifications()->count());

        // HTX_MEMBER cannot trigger sync-system endpoint
        $this->asHeaders($memberA['headers'])
            ->postJson('/api/v1/notifications/sync-system')
            ->assertStatus(403);

        // MAJ-B05: CheckLowStockInventoryJob recognizes ACTIVE batches (not AVAILABLE)
        $matB = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'sku' => 'MAT-B-SUFF',
            'name' => 'Phân NPK Đủ Tồn',
            'category' => 'FERTILIZER',
            'unit' => 'kg',
            'reorder_threshold' => 10,
            'status' => 'ACTIVE',
        ]);
        MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'material_id' => $matB->id,
            'batch_number' => 'LOT-B-01',
            'quantity' => 50,
            'initial_quantity' => 50,
            'unit_cost' => 15000,
            'status' => 'ACTIVE',
        ]);

        (new CheckLowStockInventoryJob)->handle();
        // Stock (50) >= threshold (10) => must NOT send false low-stock alert!
        $this->assertSame(0, $ownerB['user']->notifications()->count());

        // DebtSettlementModel tenant isolation & listSeasonSettlements empty-guard
        $debtB = ReceivablePayableModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'debt_code' => 'CN-B-01',
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_name' => 'Xã viên B',
            'original_amount' => 1000000,
            'outstanding_amount' => 500000,
            'due_date' => now()->addDays(15)->toDateString(),
            'status' => 'PARTIALLY_SETTLED',
        ]);
        DebtSettlementModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'debt_id' => $debtB->id,
            'settlement_type' => 'MANUAL',
            'status' => 'POSTED',
            'settlement_date' => now()->toDateString(),
            'amount' => 500000,
            'payment_method' => 'CASH',
            'created_at' => now(),
        ]);

        app(TenantContext::class)->setCooperativeId($coopA->id);
        $this->assertSame(0, DebtSettlementModel::count());

        $this->asHeaders($ownerA['headers'])
            ->getJson('/api/v1/harvests/settlements')
            ->assertStatus(200)
            ->assertJsonCount(0, 'data');
    }

    public function test_crit08_cross_tenant_fk_idors_production_unit_403_and_crops_hardening(): void
    {
        $ownerA = $this->createCoopUser('HTX_OWNER');
        $coopA = $ownerA['coop'];
        $ownerB = $this->createCoopUser('HTX_OWNER');
        $coopB = $ownerB['coop'];
        $sysAdmin = $this->createCoopUser('SYSTEM_ADMIN');

        $warehouseB = WarehouseModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'warehouse_code' => 'KHO-B-01',
            'name' => 'Kho HTX B',
            'status' => 'ACTIVE',
        ]);
        $memberB = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'member_code' => 'XV-B-FK',
            'identity_information' => ['full_name' => 'Xã viên HTX B'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);
        $matA = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'sku' => 'VT-A-01',
            'name' => 'Phân hữu cơ A',
            'category' => 'FERTILIZER',
            'unit' => 'kg',
            'status' => 'ACTIVE',
        ]);
        $matB = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'sku' => 'VT-B-01',
            'name' => 'Phân hữu cơ B',
            'category' => 'FERTILIZER',
            'unit' => 'kg',
            'status' => 'ACTIVE',
        ]);

        $unitA = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'unit_code' => 'PU-A-FK',
            'name' => 'Vùng A',
            'crop' => 'Ớt Chuông Độc Quyền',
            'area' => 1.5,
            'status' => 'ACTIVE',
        ]);
        $seasonA = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitA->id,
            'name' => 'Vụ A',
            'crop' => 'Ớt Chuông Độc Quyền',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-06-01',
            'status' => 'ACTIVE',
        ]);

        $unitB = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopB->id,
            'unit_code' => 'PU-B-FK',
            'name' => 'Vùng B',
            'crop' => 'Ớt Chuông Độc Quyền',
            'area' => 2.0,
            'status' => 'ACTIVE',
        ]);
        $plotB = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitB->id,
            'plot_code' => 'PLOT-B-01',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        $seasonB = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unitB->id,
            'name' => 'Vụ B',
            'crop' => 'Ớt Chuông Độc Quyền',
            'start_date' => '2026-01-01',
            'expected_end_date' => '2026-06-01',
            'status' => 'ACTIVE',
        ]);
        $logB = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $seasonB->id,
            'plot_id' => $plotB->id,
            'activity_type' => 'CARE',
            'activity_date' => '2026-02-01',
            'status' => 'SUBMITTED',
        ]);

        // 1. Cross-tenant FK IDORs return 403
        $this->asHeaders($ownerA['headers'])->postJson('/api/v1/stock-issues', [
            'warehouse_id' => $warehouseB->id,
            'issue_date' => now()->toDateString(),
            'lines' => [['material_id' => $matA->id, 'quantity' => 5, 'unit_price' => 10000]],
        ])->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])->postJson('/api/v1/stock-issues', [
            'member_id' => $memberB->id,
            'issue_date' => now()->toDateString(),
            'lines' => [['material_id' => $matA->id, 'quantity' => 5, 'unit_price' => 10000]],
        ])->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])->postJson('/api/v1/stock-issues', [
            'crop_season_id' => $seasonB->id,
            'issue_date' => now()->toDateString(),
            'lines' => [['material_id' => $matA->id, 'quantity' => 5, 'unit_price' => 10000]],
        ])->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])->postJson('/api/v1/stock-receipts', [
            'warehouse_id' => $warehouseB->id,
            'receipt_date' => now()->toDateString(),
            'lines' => [['material_id' => $matA->id, 'quantity' => 5, 'unit_price' => 10000]],
        ])->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])->postJson('/api/v1/receivable-payables', [
            'debt_type' => 'RECEIVABLE',
            'counterparty_type' => 'MEMBER',
            'counterparty_id' => $memberB->id,
            'counterparty_name' => 'Cross Tenant Member',
            'original_amount' => 100000,
            'due_date' => now()->addDays(10)->toDateString(),
        ])->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])->postJson("/api/v1/crop-seasons/{$seasonA->id}/boms", [
            'items' => [['material_id' => $matB->id, 'planned_quantity' => 10]],
        ])->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])->postJson('/api/v1/members', [
            'member_code' => 'XV-A-IDOR',
            'member_type' => 'OFFICIAL',
            'user_id' => $ownerB['user']->id,
            'identity_information' => ['full_name' => 'Attach Foreign User'],
        ])->assertStatus(403)->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        // 2. ProductionUnit children return 403 (NOT HTTP 500 null-pointer oracle!)
        $this->asHeaders($ownerA['headers'])
            ->getJson("/api/v1/farm-plots/{$plotB->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])
            ->getJson("/api/v1/farming-logs/{$logB->id}")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        $this->asHeaders($ownerA['headers'])
            ->getJson("/api/v1/crop-seasons/{$seasonB->id}/material-reconciliations")
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'UNAUTHORIZED_TENANT_ACCESS');

        // 3. CropController public leak & global catalog protection
        $cropId = (string) Str::uuid();
        DB::table('crops')->insert([
            'id' => $cropId,
            'crop_code' => 'CROP-PRIV-01',
            'name' => 'Ớt Chuông Độc Quyền',
            'category' => 'VEGETABLE',
            'status' => 'ACTIVE',
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        // Truly unauthenticated GET /crops must NOT leak cross-tenant seasons_count
        $publicCrops = $this->asGuest()->getJson('/api/v1/crops')->assertStatus(200);
        $publicMatch = collect($publicCrops->json('data'))->firstWhere('id', $cropId);
        $this->assertSame(0, $publicMatch['seasons_count'] ?? null);

        // Authenticated Coop A sees ONLY its own 1 matching season (never Coop B's season)
        $authCropsA = $this->asHeaders($ownerA['headers'])->getJson('/api/v1/crops')->assertStatus(200);
        $authMatchA = collect($authCropsA->json('data'))->firstWhere('id', $cropId);
        $this->assertSame(1, $authMatchA['seasons_count'] ?? null);

        // Tenant HTX_OWNER cannot mutate or delete shared global crop catalog
        $this->asHeaders($ownerA['headers'])
            ->patchJson("/api/v1/crops/{$cropId}", ['name' => 'Hijacked Crop'])
            ->assertStatus(403);
        $this->asHeaders($ownerA['headers'])
            ->deleteJson("/api/v1/crops/{$cropId}")
            ->assertStatus(403);

        // SYSTEM_ADMIN cannot hard-delete a crop currently referenced by seasons (409 CROP_IN_USE)
        $this->asHeaders($sysAdmin['headers'])
            ->deleteJson("/api/v1/crops/{$cropId}")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'CROP_IN_USE');
    }

    public function test_crit09_maj_b03_and_maj_b04_audit_chain_request_id_and_rbac_revocation(): void
    {
        $ownerA = $this->createCoopUser('HTX_OWNER');
        $coopA = $ownerA['coop'];
        $sysAdmin = $this->createCoopUser('SYSTEM_ADMIN');
        $storekeeperA = $this->createCoopUser('STOREKEEPER', $coopA);

        // 1. Global audit event logged under active TenantContext stays global & doesn't break Coop A chain
        app(TenantContext::class)->setCooperativeId($coopA->id);
        $auditService = app(AuditService::class);
        $auditService->log(action: 'MEMBER_CREATED', entityType: 'Member', entityId: (string) Str::uuid(), after: ['a' => 1], cooperativeId: $coopA->id);
        $globalEntityId = (string) Str::uuid();
        $auditService->log(action: 'ROLE_PERMISSIONS_UPDATED', entityType: 'Role', entityId: $globalEntityId, after: ['b' => 2], cooperativeId: null);
        $auditService->log(action: 'MEMBER_UPDATED', entityType: 'Member', entityId: (string) Str::uuid(), after: ['a' => 2], cooperativeId: $coopA->id);

        $globalEvent = AuditEventModel::withoutGlobalScopes()
            ->where('action', 'ROLE_PERMISSIONS_UPDATED')
            ->where('entity_id', $globalEntityId)
            ->firstOrFail();
        $this->assertNull($globalEvent->cooperative_id);
        $verifyCoopA = app(AuditQueryService::class)->verifyHashChain($coopA->id);
        $this->assertTrue($verifyCoopA['is_valid']);

        // 2. Prefix deletion (genesis prev_hash tampering) is caught by verifyHashChain
        $coopTamper = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-TAMP-'.Str::random(4),
            'legal_name' => 'HTX Kiểm Chứng Prefix',
            'status' => 'ACTIVE',
        ]);
        $fakePrevHash = str_repeat('a', 64);
        $tamperEntityId = (string) Str::uuid();
        $payload = [
            'action' => 'TAMPERED_GENESIS',
            'entity_type' => 'Test',
            'entity_id' => $tamperEntityId,
            'before' => null,
            'after' => ['x' => 1],
            'actor_id' => null,
            'cooperative_id' => $coopTamper->id,
            'request_id' => null,
        ];
        AuditEventModel::create([
            'cooperative_id' => $coopTamper->id,
            'action' => 'TAMPERED_GENESIS',
            'entity_type' => 'Test',
            'entity_id' => $tamperEntityId,
            'after_reference' => ['x' => 1],
            'prev_hash' => $fakePrevHash,
            'current_hash' => AuditService::computeEventHash($payload, $fakePrevHash),
            'created_at' => now(),
        ]);

        $tamperCheck = app(AuditQueryService::class)->verifyHashChain($coopTamper->id);
        $this->assertFalse($tamperCheck['is_valid']);
        $this->assertSame('GENESIS_LINK_MISMATCH', $tamperCheck['anomalies'][0]['anomaly_type']);

        // 3. MAJ-B04: Oversized/malformed X-Request-ID is replaced with valid UUID (<= 64 chars)
        $oversizedReqId = str_repeat('A', 180).' <script>';
        $resp = $this->asHeaders(array_merge($ownerA['headers'], [
            'X-Request-ID' => $oversizedReqId,
        ]))->getJson('/api/v1/members');
        $resp->assertStatus(200);
        $returnedReqId = (string) $resp->headers->get('X-Request-ID');
        $this->assertLessThanOrEqual(64, strlen($returnedReqId));
        $this->assertTrue(Str::isUuid($returnedReqId));

        // 4. MAJ-B03: SYSTEM_ADMIN cannot be granted business approval permissions via RoleController
        $sysAdminRoleId = RoleModel::where('code', 'SYSTEM_ADMIN')->value('id');
        $this->asHeaders($sysAdmin['headers'])
            ->putJson("/api/v1/roles/{$sysAdminRoleId}/permissions", [
                'permissions' => ['OCOP_DECISION.APPROVE'],
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'FORBIDDEN_SOD_VIOLATION');

        // 5. MAJ-B03: Revoking ALL permissions from a role in seeded DB immediately denies Gate (no fallback bypass)
        $storekeeperRole = RoleModel::where('code', 'STOREKEEPER')->firstOrFail();
        $storekeeperRole->permissions()->sync([]);
        $freshStorekeeper = $storekeeperA['user']->fresh(['roles.permissions']);
        $this->assertFalse(Gate::forUser($freshStorekeeper)->allows('INVENTORY.READ'));
    }
}
