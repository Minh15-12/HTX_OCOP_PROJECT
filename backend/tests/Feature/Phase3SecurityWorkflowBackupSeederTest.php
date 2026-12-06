<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;
use Modules\Notification\Application\Jobs\CheckLowStockInventoryJob;
use Modules\Notification\Application\Jobs\CheckOverdueCapitalJob;
use Modules\Notification\Application\Jobs\ReleaseExpiredQuarantinePlotsJob;
use Tests\TestCase;

class Phase3SecurityWorkflowBackupSeederTest extends TestCase
{
    private function createCoop(string $code = 'HTX_P3'): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => $code.'_'.strtoupper(Str::random(4)),
            'legal_name' => 'HTX Nông Nghiệp Tân Tiến Test P3',
            'status' => 'ACTIVE',
        ]);
    }

    private function createUserWithRole(CooperativeModel $coop, string $roleCode, array $perms = []): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        foreach ($perms as $pCode) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $pCode],
                ['id' => (string) Str::uuid(), 'name' => 'Perm '.$pCode, 'module' => 'System']
            );
            if (!$role->permissions()->where('permissions.id', $perm->id)->exists()) {
                $role->permissions()->attach($perm->id);
            }
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => strtolower($roleCode).'_'.Str::random(5),
            'email' => strtolower($roleCode).'_'.Str::random(5).'@htxtantien.vn',
            'password' => Hash::make('Secret123!'),
            'full_name' => 'Test '.$roleCode,
            'cooperative_id' => $coop->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->sync([$role->id]);

        return $user;
    }

    public function test_4_level_workflow_sod_role_gates_and_cross_tenant_isolation(): void
    {
        $coopA = $this->createCoop('HTX_A');
        $coopB = $this->createCoop('HTX_B');

        $perms = ['COOPERATIVE.READ', 'FINANCE.READ', 'AUDIT.READ'];
        $staff = $this->createUserWithRole($coopA, 'HTX_STAFF', $perms);
        $agri = $this->createUserWithRole($coopA, 'AGRICULTURE_OFFICER', $perms);
        $accountant = $this->createUserWithRole($coopA, 'ACCOUNTANT', $perms);
        $director = $this->createUserWithRole($coopA, 'HTX_DIRECTOR', $perms);
        $owner = $this->createUserWithRole($coopA, 'HTX_OWNER', $perms);
        $ownerB = $this->createUserWithRole($coopB, 'HTX_OWNER', $perms);

        $entityId = (string) Str::uuid();

        // Level 1: Staff submits
        $l1 = $this->actingAs($staff, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SurplusDistributionPlan',
            'entity_id' => $entityId,
            'title' => 'Phương án phân phối thặng dư 2026',
            'reason' => 'Trình duyệt kế toán kiểm tra số liệu TT 71/2024',
        ]);
        $l1->assertStatus(200)->assertJsonPath('data.current_state', 'L1_SUBMITTED');

        // SoD check: Staff (original submitter) cannot approve L2 even if attempting advance
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SurplusDistributionPlan',
            'entity_id' => $entityId,
        ])->assertStatus(403);

        // Role gate: Agriculture Officer cannot approve L2 (Accountant required)
        $this->actingAs($agri, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SurplusDistributionPlan',
            'entity_id' => $entityId,
        ])->assertStatus(403)->assertJsonPath('error.code', 'WORKFLOW_ROLE_FORBIDDEN');

        // Level 2: Accountant reviews & checks
        $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SurplusDistributionPlan',
            'entity_id' => $entityId,
            'reason' => 'Đã đối soát B01/B02-HTX cân đối',
        ])->assertStatus(200)->assertJsonPath('data.current_state', 'L2_ACCOUNTANT_REVIEWED');

        // Role gate: Accountant cannot approve L3 (Director/Owner required)
        $this->actingAs($accountant, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SurplusDistributionPlan',
            'entity_id' => $entityId,
        ])->assertStatus(403);

        // Level 3: Director approves
        $this->actingAs($director, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SurplusDistributionPlan',
            'entity_id' => $entityId,
            'reason' => 'Thống nhất phương án phân phối',
        ])->assertStatus(200)->assertJsonPath('data.current_state', 'L3_DIRECTOR_APPROVED');

        // Role gate: Director cannot finalize L4 (HTX_OWNER required)
        $this->actingAs($director, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SurplusDistributionPlan',
            'entity_id' => $entityId,
        ])->assertStatus(403)->assertJsonPath('error.code', 'WORKFLOW_ROLE_FORBIDDEN');

        // Cross-tenant isolation: Tenant B Owner sees empty/new DRAFT under Coop B, never Coop A's instance
        $crossList = $this->actingAs($ownerB, 'sanctum')->getJson('/api/v1/workflows');
        $crossList->assertStatus(200);
        $this->assertCount(0, $crossList->json('data'));

        // Level 4: HTX_OWNER finalizes
        $l4 = $this->actingAs($owner, 'sanctum')->postJson('/api/v1/workflows/advance', [
            'entity_type' => 'SurplusDistributionPlan',
            'entity_id' => $entityId,
            'reason' => 'Phê duyệt chính thức và ký ban hành',
        ]);
        $l4->assertStatus(200)->assertJsonPath('data.current_state', 'L4_OWNER_FINALIZED');
        $this->assertNotNull($l4->json('data.completed_at'));
        $this->assertCount(4, $l4->json('data.transitions'));
    }

    public function test_system_backup_and_restore_admin_only_and_sha256_integrity(): void
    {
        $coop = $this->createCoop('HTX_BKP');
        $owner = $this->createUserWithRole($coop, 'HTX_OWNER', ['COOPERATIVE.READ']);
        $sysAdmin = $this->createUserWithRole($coop, 'SYSTEM_ADMIN', ['COOPERATIVE.READ']);

        // Non-admin blocked 403
        $this->actingAs($owner, 'sanctum')->getJson('/api/v1/system/backups')->assertStatus(403);
        $this->actingAs($owner, 'sanctum')->postJson('/api/v1/system/backups')->assertStatus(403);

        $member = MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV-BKP-001',
            'identity_information' => ['full_name' => 'Xã viên Kiểm thử Sao lưu', 'citizen_id' => '068089112233'],
            'member_type' => 'OFFICIAL',
            'status' => 'ACTIVE',
        ]);

        $createdFilename = null;
        try {
            $createRes = $this->actingAs($sysAdmin, 'sanctum')->postJson('/api/v1/system/backups');
            $createRes->assertStatus(201);
            $createdFilename = $createRes->json('data.filename');
            $this->assertNotEmpty($createdFilename);
            $this->assertNotEmpty($createRes->json('data.sha256'));

            // Simulate row loss in DB
            DB::table('members')->where('id', $member->id)->delete();
            $this->assertDatabaseMissing('members', ['id' => $member->id]);

            // Restore recovers deleted record cleanly
            $restoreRes = $this->actingAs($sysAdmin, 'sanctum')->postJson("/api/v1/system/backups/{$createdFilename}/restore");
            $restoreRes->assertStatus(200);
            $this->assertGreaterThanOrEqual(1, $restoreRes->json('data.restored_missing_rows'));
            $this->assertDatabaseHas('members', ['id' => $member->id, 'member_code' => 'XV-BKP-001']);

            // Corrupt backup file and verify SHA-256 tamper protection rejects restore 422
            $backupPath = storage_path('app/backups'.DIRECTORY_SEPARATOR.$createdFilename);
            File::append($backupPath, "\n ");

            $tamperRes = $this->actingAs($sysAdmin, 'sanctum')->postJson("/api/v1/system/backups/{$createdFilename}/restore");
            $tamperRes->assertStatus(422)->assertJsonPath('error.code', 'BACKUP_CHECKSUM_MISMATCH');
        } finally {
            if ($createdFilename) {
                @unlink(storage_path('app/backups'.DIRECTORY_SEPARATOR.$createdFilename));
                @unlink(storage_path('app/backups'.DIRECTORY_SEPARATOR.$createdFilename.'.sha256'));
            }
        }
    }

    public function test_notification_jobs_and_release_expired_quarantines_and_audit_chain(): void
    {
        $coop = $this->createCoop('HTX_JOB');
        $owner = $this->createUserWithRole($coop, 'HTX_OWNER', ['AUDIT.READ']);
        $storekeeper = $this->createUserWithRole($coop, 'STOREKEEPER');

        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'PUC-JOB-01',
            'name' => 'Vùng Test Cron',
            'crop' => 'Ớt chuông Sweet Palermo',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);

        $expiredPlot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'PLOT-EXP-Q',
            'area' => 1000,
            'status' => 'IN_QUARANTINE',
            'quarantine_until' => now()->subDay()->toDateString(),
        ]);

        // Overdue capital commitment member
        MemberModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'member_code' => 'XV-OVERDUE-01',
            'identity_information' => ['full_name' => 'Xã viên Quá hạn Góp vốn', 'citizen_id' => '068089445566'],
            'member_type' => 'OFFICIAL',
            'committed_capital' => 50000000,
            'commitment_deadline' => now()->subDays(2)->toDateString(),
            'status' => 'ACTIVE',
        ]);

        // Low stock material threshold test
        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'sku' => 'MAT-LOW-01',
            'name' => 'Chế phẩm sinh học test tồn thấp',
            'category' => 'FERTILIZER',
            'unit' => 'KG',
            'reorder_threshold' => 50,
            'status' => 'ACTIVE',
        ]);
        $rcp = StockReceiptModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'receipt_number' => 'PNK-LOW-01',
            'receipt_date' => now()->toDateString(),
            'status' => 'APPROVED',
            'total_amount' => 100000,
        ]);
        MaterialBatchModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'material_id' => $material->id,
            'batch_number' => 'LOT-LOW-01',
            'initial_quantity' => 5,
            'quantity' => 5,
            'status' => 'AVAILABLE',
        ]);

        // Run cron jobs directly
        $released = (new ReleaseExpiredQuarantinePlotsJob)->handle();
        $this->assertGreaterThanOrEqual(1, $released);
        $this->assertEquals('ACTIVE', $expiredPlot->fresh()->status);

        (new CheckOverdueCapitalJob)->handle();
        (new CheckLowStockInventoryJob)->handle();

        $this->assertGreaterThanOrEqual(1, DB::table('notifications')->where('notifiable_id', $owner->id)->count());
        $this->assertGreaterThanOrEqual(1, DB::table('notifications')->where('notifiable_id', $storekeeper->id)->count());

        // Audit hash chain verification passes 100%
        $auditService = app(AuditService::class);
        $auditService->log('PHASE3_CHECK_1', 'System', $coop->id, null, ['ok' => true], $owner->id, $coop->id);
        $auditService->log('PHASE3_CHECK_2', 'System', $coop->id, null, ['ok' => true], $owner->id, $coop->id);

        $verifyRes = $this->actingAs($owner, 'sanctum')->getJson('/api/v1/audit-logs/verify/hash-chain');
        $verifyRes->assertStatus(200);
        $verifyRes->assertJsonPath('data.is_valid', true);
    }
}
