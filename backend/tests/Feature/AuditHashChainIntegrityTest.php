<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Modules\Audit\Application\Services\AuditQueryService;
use Modules\Audit\Application\Services\AuditService;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Tests\TestCase;

class AuditHashChainIntegrityTest extends TestCase
{
    use RefreshDatabase;

    public function test_global_events_never_contaminate_cooperative_hash_chains_and_system_verify_partitions_cleanly(): void
    {
        $coopA = CooperativeModel::create([
            'cooperative_code' => 'HTX-AUDIT-A',
            'legal_name' => 'HTX Audit A',
            'display_name' => 'HTX Audit A',
            'status' => 'ACTIVE',
        ]);
        $coopB = CooperativeModel::create([
            'cooperative_code' => 'HTX-AUDIT-B',
            'legal_name' => 'HTX Audit B',
            'display_name' => 'HTX Audit B',
            'status' => 'ACTIVE',
        ]);

        $auditService = app(AuditService::class);

        // Interleave Tenant A, Global (cooperative_id = null), and Tenant B events
        $auditService->log('COOP_A_EVENT_1', 'TestEntity', $coopA->id, null, ['step' => 1], null, $coopA->id);
        $auditService->log('AUTH_LOGIN_FAILED', 'User', null, null, ['username' => 'intruder'], null, null);
        $auditService->log('COOP_B_EVENT_1', 'TestEntity', $coopB->id, null, ['step' => 1], null, $coopB->id);
        $auditService->log('COOP_A_EVENT_2', 'TestEntity', $coopA->id, ['step' => 1], ['step' => 2], null, $coopA->id);
        $auditService->log('CRITERIA_VERSION_PUBLISHED', 'Criteria', null, null, ['version' => '2025'], null, null);

        $eventsA = AuditEventModel::withoutGlobalScopes()
            ->where('cooperative_id', $coopA->id)
            ->orderBy('created_at', 'asc')->orderBy('id', 'asc')->get();
        $eventsGlobal = AuditEventModel::withoutGlobalScopes()
            ->whereNull('cooperative_id')
            ->orderBy('created_at', 'asc')->orderBy('id', 'asc')->get();

        $this->assertCount(2, $eventsA);
        $this->assertCount(2, $eventsGlobal);

        // Global event #1 starts its own genesis chain rather than stealing Coop A's tail hash
        $this->assertSame(str_repeat('0', 64), $eventsGlobal[0]->prev_hash);
        $this->assertSame($eventsGlobal[0]->current_hash, $eventsGlobal[1]->prev_hash);

        // Coop A event #2 chains strictly to Coop A event #1 despite intervening global & Coop B writes
        $this->assertSame($eventsA[0]->current_hash, $eventsA[1]->prev_hash);

        $queryService = app(AuditQueryService::class);
        $resA = $queryService->verifyHashChain($coopA->id);
        $resB = $queryService->verifyHashChain($coopB->id);
        $resGlobal = $queryService->verifyHashChain(null, true);
        $resAll = $queryService->verifyHashChain(null);

        $this->assertTrue($resA['is_valid']);
        $this->assertTrue($resB['is_valid']);
        $this->assertTrue($resGlobal['is_valid']);
        $this->assertTrue($resAll['is_valid']);
        $this->assertSame(5, $resAll['verified_continuous_blocks']);
        $this->assertSame(0, $resAll['anomaly_count']);

        // Confirm artisan audit:verify-chain reports clean exit code 0 across all scopes
        $this->artisan('audit:verify-chain')->assertExitCode(0);

        // Confirm tampering detection still immediately catches direct DB mutation
        DB::table('audit_events')
            ->where('id', $eventsA[1]->id)
            ->update(['action' => 'TAMPERED_DIRECT_SQL']);

        $resAfterTamper = $queryService->verifyHashChain($coopA->id);
        $this->assertFalse($resAfterTamper['is_valid']);
        $this->assertGreaterThan(0, $resAfterTamper['anomaly_count']);
        $this->assertSame('PAYLOAD_TAMPERED', $resAfterTamper['anomalies'][0]['anomaly_type']);
        $this->artisan('audit:verify-chain')->assertExitCode(1);
    }
}
