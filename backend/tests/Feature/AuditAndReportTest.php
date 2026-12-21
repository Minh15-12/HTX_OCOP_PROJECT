<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\FinalDecisionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class AuditAndReportTest extends TestCase
{
    private function createAuthUser(?CooperativeModel $cooperative = null, string $roleName = 'COOP_ADMIN'): array
    {
        $cooperative = $cooperative ?: CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_RPT_'.Str::random(4),
            'legal_name' => 'HTX Nông Nghiệp Báo Cáo',
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['name' => $roleName],
            ['id' => (string) Str::uuid(), 'code' => $roleName, 'display_name' => $roleName, 'description' => $roleName]
        );

        $permCodes = [
            'AUDIT.READ',
            'REPORT.READ',
            'REPORT.EXPORT',
            'OCOP_APPLICATION.READ',
            'OCOP_APPLICATION.CREATE',
            'OCOP_APPLICATION.UPDATE',
            'OCOP_EVIDENCE.READ',
            'OCOP_EVIDENCE.DOWNLOAD',
            'OCOP_DECISION.READ',
            'OCOP_DECISION.APPROVE',
            'FINANCE.READ',
        ];
        $permIds = [];
        foreach ($permCodes as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'Audit']
            );
            $permIds[] = $perm->id;
        }
        $role->permissions()->syncWithoutDetaching($permIds);

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'user_rpt_'.Str::random(4),
            'email' => 'user_rpt_'.Str::random(4).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Nguyễn Văn Báo Cáo',
            'cooperative_id' => $cooperative->id,
            'status' => 'ACTIVE',
        ]);

        $user->roles()->attach($role->id);
        $token = $user->createToken('test_token')->plainTextToken;

        return [
            'user' => $user,
            'cooperative' => $cooperative,
            'token' => $token,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    private function createTestApplicationContext(string $cooperativeId): array
    {
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperativeId,
            'product_code' => 'PROD-RPT-'.Str::random(4),
            'product_name' => 'Mật Ong Rừng OCOP',
            'category' => 'FOOD',
            'unit' => 'BOTTLE',
            'status' => 'ACTIVE',
        ]);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-RPT-'.Str::random(4),
            'name' => 'Bộ tiêu chí OCOP 2026',
            'status' => 'PUBLISHED',
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperativeId,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-RPT-'.Str::random(4),
            'status' => 'APPROVED',
        ]);

        return [
            'app' => $app,
            'product' => $product,
            'version' => $version,
        ];
    }

    public function test_list_and_filter_audit_logs(): void
    {
        $auth = $this->createAuthUser();
        $auditPerm = PermissionModel::firstOrCreate(
            ['code' => 'AUDIT.READ'],
            ['id' => (string) Str::uuid(), 'module' => 'AUDIT', 'name' => 'Xem nhật ký kiểm toán']
        );
        if ($role = $auth['user']->roles()->first()) {
            $role->permissions()->syncWithoutDetaching([$auditPerm->id]);
        }

        $event1 = AuditEventModel::create([
            'id' => (string) Str::uuid(),
            'actor_id' => $auth['user']->id,
            'action' => 'EVIDENCE_UPLOADED',
            'entity_type' => 'Evidence',
            'entity_id' => (string) Str::uuid(),
            'cooperative_id' => $auth['cooperative']->id,
            'created_at' => now(),
        ]);

        $event2 = AuditEventModel::create([
            'id' => (string) Str::uuid(),
            'actor_id' => $auth['user']->id,
            'action' => 'OCOP_RESULT_APPROVED',
            'entity_type' => 'FinalDecision',
            'entity_id' => (string) Str::uuid(),
            'cooperative_id' => $auth['cooperative']->id,
            'created_at' => now(),
        ]);

        // Query Audit Logs List
        $response = $this->withHeaders($auth['headers'])
            ->getJson('/api/v1/audit-logs?action=EVIDENCE_UPLOADED');

        $response->assertStatus(200);
        $response->assertJsonPath('success', true);
        $response->assertJsonCount(1, 'data');
        $response->assertJsonPath('data.0.id', $event1->id);

        // Query Audit Detail
        $detailResp = $this->withHeaders($auth['headers'])
            ->getJson("/api/v1/audit-logs/{$event2->id}");

        $detailResp->assertStatus(200);
        $detailResp->assertJsonPath('data.action', 'OCOP_RESULT_APPROVED');
    }

    public function test_audit_logs_are_immutable_no_update_or_delete_routes(): void
    {
        $auth = $this->createAuthUser();
        $event = AuditEventModel::create([
            'id' => (string) Str::uuid(),
            'actor_id' => $auth['user']->id,
            'action' => 'MEMBER_APPROVED',
            'entity_type' => 'Member',
            'entity_id' => (string) Str::uuid(),
            'created_at' => now(),
        ]);

        // PUT request should return 405 Method Not Allowed / 404
        $putResp = $this->withHeaders($auth['headers'])
            ->putJson("/api/v1/audit-logs/{$event->id}", ['action' => 'MODIFIED']);
        $this->assertTrue(in_array($putResp->status(), [404, 405], true));

        // DELETE request should return 405 Method Not Allowed / 404
        $delResp = $this->withHeaders($auth['headers'])
            ->deleteJson("/api/v1/audit-logs/{$event->id}");
        $this->assertTrue(in_array($delResp->status(), [404, 405], true));
    }

    public function test_trace_ocop_application_lifecycle(): void
    {
        $auth = $this->createAuthUser();
        $ctx = $this->createTestApplicationContext($auth['cooperative']->id);

        AuditEventModel::create([
            'id' => (string) Str::uuid(),
            'actor_id' => $auth['user']->id,
            'action' => 'OCOP_APPLICATION_CREATED',
            'entity_type' => 'OcopApplication',
            'entity_id' => $ctx['app']->id,
            'cooperative_id' => $auth['cooperative']->id,
            'created_at' => now(),
        ]);

        $traceResp = $this->withHeaders($auth['headers'])
            ->getJson("/api/v1/audit-logs/trace/ocop/{$ctx['app']->id}");

        $traceResp->assertStatus(200);
        $traceResp->assertJsonPath('success', true);
        $traceResp->assertJsonPath('data.application.id', $ctx['app']->id);
        $traceResp->assertJsonPath('data.application.status', 'APPROVED');
    }

    public function test_dashboard_summary_report(): void
    {
        $auth = $this->createAuthUser();
        $this->createTestApplicationContext($auth['cooperative']->id);

        $response = $this->withHeaders($auth['headers'])
            ->getJson('/api/v1/reports/dashboard');

        $response->assertStatus(200);
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('data.cooperative_id', $auth['cooperative']->id);
        $this->assertArrayHasKey('members', $response->json('data'));
        $this->assertArrayHasKey('ocop_applications', $response->json('data'));
    }

    public function test_ocop_readiness_checklist(): void
    {
        $auth = $this->createAuthUser();
        $ctx = $this->createTestApplicationContext($auth['cooperative']->id);

        $response = $this->withHeaders($auth['headers'])
            ->getJson("/api/v1/reports/ocop-readiness/{$ctx['app']->id}");

        $response->assertStatus(200);
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('data.application_id', $ctx['app']->id);
        $this->assertArrayHasKey('metrics', $response->json('data'));
        $this->assertArrayHasKey('checklist', $response->json('data'));
    }

    public function test_generate_dossier_pdf_and_download(): void
    {
        Storage::fake('local');
        $auth = $this->createAuthUser();
        $ctx = $this->createTestApplicationContext($auth['cooperative']->id);

        // Request dossier PDF generation
        $genResp = $this->withHeaders($auth['headers'])
            ->postJson("/api/v1/documents/generate/ocop-dossier/{$ctx['app']->id}");

        $genResp->assertStatus(201);
        $genResp->assertJsonPath('success', true);
        $genResp->assertJsonPath('data.document_type', 'OCOP_DOSSIER');
        $genResp->assertJsonPath('data.source_entity_id', $ctx['app']->id);

        $docId = $genResp->json('data.id');
        $this->assertNotEmpty($genResp->json('data.checksum'));

        // Download generated document
        $downResp = $this->withHeaders($auth['headers'])
            ->getJson("/api/v1/documents/{$docId}/download");

        $downResp->assertStatus(200);
        $this->assertStringContainsString('BỘ HỒ SƠ ĐÁNH GIÁ VÀ PHÂN HẠNG SẢN PHẨM OCOP', $downResp->getContent());

        $this->assertDatabaseHas('generated_documents', [
            'id' => $docId,
            'document_type' => 'OCOP_DOSSIER',
        ]);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'DOCUMENT_GENERATED',
        ]);
    }

    public function test_generate_certificate_pdf_and_download(): void
    {
        Storage::fake('local');
        $auth = $this->createAuthUser();
        $ctx = $this->createTestApplicationContext($auth['cooperative']->id);

        // Attach Final Decision (APPROVED)
        $decision = FinalDecisionModel::create([
            'id' => (string) Str::uuid(),
            'application_id' => $ctx['app']->id,
            'decision_number' => 'QD-999/UBND-OCOP',
            'decision_date' => '2026-09-04',
            'final_classification' => '4_STAR',
            'status' => 'ISSUED',
        ]);

        // Request certificate generation
        $certResp = $this->withHeaders($auth['headers'])
            ->postJson("/api/v1/documents/generate/certificate/{$ctx['app']->id}");

        $certResp->assertStatus(201);
        $certResp->assertJsonPath('success', true);
        $certResp->assertJsonPath('data.document_type', 'OCOP_CERTIFICATE');

        $docId = $certResp->json('data.id');

        // Download Certificate
        $downResp = $this->withHeaders($auth['headers'])
            ->getJson("/api/v1/documents/{$docId}/download");

        $downResp->assertStatus(200);
        $this->assertStringContainsString('GIẤY CHỨNG NHẬN SẢN PHẨM OCOP', $downResp->getContent());
        $this->assertStringContainsString('QD-999/UBND-OCOP', $downResp->getContent());

        $this->assertDatabaseHas('audit_events', [
            'action' => 'CERTIFICATE_GENERATED',
        ]);
    }

    public function test_export_receivables_payables_xlsx(): void
    {
        $auth = $this->createAuthUser();

        $response = $this->withHeaders($auth['headers'])
            ->get('/api/v1/reports/export/receivables-payables');

        $response->assertStatus(200);
        $this->assertStringContainsString('attachment;', $response->headers->get('content-disposition'));
        $this->assertStringContainsString('so_cong_no_', $response->headers->get('content-disposition'));
        $this->assertStringContainsString('.xlsx', $response->headers->get('content-disposition'));
    }

    public function test_export_inventory_stock_xlsx(): void
    {
        $auth = $this->createAuthUser();

        $response = $this->withHeaders($auth['headers'])
            ->get('/api/v1/reports/export/inventory-stock');

        $response->assertStatus(200);
        $this->assertStringContainsString('attachment;', $response->headers->get('content-disposition'));
        $this->assertStringContainsString('ton_kho_vat_tu_', $response->headers->get('content-disposition'));
        $this->assertStringContainsString('.xlsx', $response->headers->get('content-disposition'));
    }

    public function test_export_farming_logs_xlsx(): void
    {
        $auth = $this->createAuthUser();

        $response = $this->withHeaders($auth['headers'])
            ->get('/api/v1/reports/export/farming-logs');

        $response->assertStatus(200);
        $this->assertStringContainsString('attachment;', $response->headers->get('content-disposition'));
        $this->assertStringContainsString('nhat_ky_canh_tac_vietgap_', $response->headers->get('content-disposition'));
        $this->assertStringContainsString('.xlsx', $response->headers->get('content-disposition'));
    }

    public function test_verify_hash_chain_endpoint(): void
    {
        $auth = $this->createAuthUser();

        $response = $this->withHeaders($auth['headers'])
            ->get('/api/v1/audit-logs/verify/hash-chain');

        $response->assertStatus(200);
        $response->assertJsonStructure([
            'success',
            'data' => [
                'is_valid',
                'integrity_score',
                'total_blocks_checked',
                'verified_continuous_blocks',
                'anomaly_count',
                'latest_block_hash',
                'algorithm',
                'verified_at',
            ],
            'message',
        ]);
        $this->assertEquals('SHA-256 Tamper-Evident Chaining', $response->json('data.algorithm'));
    }

    public function test_audit_logs_expose_hash_actor_severity_sanitized_payload_and_server_filters(): void
    {
        $auth = $this->createAuthUser(null, 'HTX_SUPERVISOR');
        $auditService = app(AuditService::class);

        $entityId = (string) Str::uuid();
        $auditService->log(
            action: 'SECURITY_ALERT_TENANT_TAMPERING',
            entityType: 'User',
            entityId: $entityId,
            before: ['password' => 'top-secret-123', 'status' => 'ACTIVE'],
            after: ['access_token' => 'tok_abc', 'requested_cooperative_id' => 'coop-other'],
            actorId: $auth['user']->id,
            cooperativeId: $auth['cooperative']->id
        );
        $auditService->log(
            action: 'CASH_TRANSACTION_POSTED',
            entityType: 'CashTransaction',
            entityId: $entityId,
            before: ['status' => 'APPROVED'],
            after: ['status' => 'POSTED', 'amount' => 5000000],
            actorId: $auth['user']->id,
            cooperativeId: $auth['cooperative']->id
        );
        $auditService->log(
            action: 'FARMING_LOG_AMENDED',
            entityType: 'FarmingLogAmendment',
            entityId: $entityId,
            before: ['dosage' => '100ml'],
            after: ['dosage' => '120ml'],
            actorId: $auth['user']->id,
            cooperativeId: $auth['cooperative']->id
        );

        // 1. Summary endpoint
        $summaryResp = $this->withHeaders($auth['headers'])->getJson('/api/v1/audit-logs/summary');
        $summaryResp->assertStatus(200);
        $summaryResp->assertJsonPath('data.total_events', 3);
        $summaryResp->assertJsonPath('data.security_events', 1);
        $summaryResp->assertJsonPath('data.critical_events', 1);
        $summaryResp->assertJsonPath('data.warning_events', 1);
        $summaryResp->assertJsonPath('data.unique_actors', 1);
        $this->assertNotEmpty($summaryResp->json('data.latest_block_hash'));
        $this->assertContains('CashTransaction', $summaryResp->json('data.facets.entity_types'));

        // 2. Severity & module filters + payload sanitization + actor & hash exposure
        $secResp = $this->withHeaders($auth['headers'])->getJson('/api/v1/audit-logs?severity=SECURITY');
        $secResp->assertStatus(200);
        $secResp->assertJsonCount(1, 'data');
        $secResp->assertJsonPath('data.0.severity', 'SECURITY');
        $secResp->assertJsonPath('data.0.module', 'Identity');
        $secResp->assertJsonPath('data.0.actor_name', 'Nguyễn Văn Báo Cáo');
        $secResp->assertJsonPath('data.0.before_reference.password', '[REDACTED]');
        $secResp->assertJsonPath('data.0.after_reference.access_token', '[REDACTED]');
        $this->assertEquals(64, strlen((string) $secResp->json('data.0.current_hash')));
        $this->assertEquals(64, strlen((string) $secResp->json('data.0.prev_hash')));

        // 3. Module filter & search by actor name
        $finResp = $this->withHeaders($auth['headers'])->getJson('/api/v1/audit-logs?module=Finance&search=B%C3%A1o%20C%C3%A1o');
        $finResp->assertStatus(200);
        $finResp->assertJsonCount(1, 'data');
        $finResp->assertJsonPath('data.0.action', 'CASH_TRANSACTION_POSTED');
        $finResp->assertJsonPath('data.0.severity', 'CRITICAL');

        // 4. Detail endpoint returns chain_neighbors linking blocks
        $eventId = $finResp->json('data.0.id');
        $detailResp = $this->withHeaders($auth['headers'])->getJson("/api/v1/audit-logs/{$eventId}");
        $detailResp->assertStatus(200);
        $detailResp->assertJsonPath('data.chain_neighbors.prev_hash_matches', true);
        $this->assertNotEmpty($detailResp->json('data.chain_neighbors.prev_event_id'));
        $this->assertNotEmpty($detailResp->json('data.chain_neighbors.next_event_id'));

        // 5. Generic entity trace endpoint
        $traceResp = $this->withHeaders($auth['headers'])
            ->getJson("/api/v1/audit-logs/trace/entity?entity_type=CashTransaction&entity_id={$entityId}");
        $traceResp->assertStatus(200);
        $traceResp->assertJsonPath('data.events_count', 1);
        $traceResp->assertJsonPath('data.audit_timeline.0.action', 'CASH_TRANSACTION_POSTED');
    }

    public function test_audit_endpoints_enforce_strict_cross_tenant_isolation(): void
    {
        $authA = $this->createAuthUser(null, 'HTX_SUPERVISOR');
        $authB = $this->createAuthUser(null, 'HTX_SUPERVISOR');
        $ctxB = $this->createTestApplicationContext($authB['cooperative']->id);

        $eventB = AuditEventModel::create([
            'id' => (string) Str::uuid(),
            'actor_id' => $authB['user']->id,
            'action' => 'OCOP_APPLICATION_SUBMITTED',
            'entity_type' => 'OcopApplication',
            'entity_id' => $ctxB['app']->id,
            'cooperative_id' => $authB['cooperative']->id,
            'created_at' => now(),
        ]);

        // Tenant A cannot read Tenant B's event detail (Global Scope returns 404 or explicit guard returns 403)
        $showResp = $this->withHeaders($authA['headers'])->getJson("/api/v1/audit-logs/{$eventB->id}");
        $this->assertTrue(in_array($showResp->status(), [403, 404], true));

        // Tenant A cannot trace Tenant B's OCOP application
        $traceOcopResp = $this->withHeaders($authA['headers'])
            ->getJson("/api/v1/audit-logs/trace/ocop/{$ctxB['app']->id}");
        $this->assertTrue(in_array($traceOcopResp->status(), [403, 404], true));

        // Tenant A cannot query Tenant B's summary by spoofing cooperative_id query param
        $summarySpoofResp = $this->withHeaders($authA['headers'])
            ->getJson("/api/v1/audit-logs/summary?cooperative_id={$authB['cooperative']->id}");
        $summarySpoofResp->assertStatus(403);
    }
}
