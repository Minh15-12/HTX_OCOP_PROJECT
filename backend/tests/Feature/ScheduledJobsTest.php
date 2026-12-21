<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Jobs\CheckEffectiveAgrochemicalCatalogJob;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Application\Jobs\ScanInventoryRegulatoryJob;
use Modules\Notification\Application\Jobs\CheckExpiringOcopCertificatesJob;
use Modules\Notification\Application\Jobs\CheckStalePendingIcsLogsJob;
use Modules\Notification\Domain\Notifications\ExpiringOcopNotification;
use Modules\Notification\Domain\Notifications\StaleIcsLogNotification;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class ScheduledJobsTest extends TestCase
{
    private function createCoop(string $suffix, string $status = 'ACTIVE'): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_JOB_'.$suffix,
            'legal_name' => 'HTX Job '.$suffix,
            'status' => $status,
        ]);
    }

    private function createUser(string $roleCode, ?string $coopId): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode]
        );

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'job_'.strtolower($roleCode).'_'.Str::random(5),
            'email' => 'job_'.Str::random(6).'@test.local',
            'password' => Hash::make('password123'),
            'full_name' => 'Job '.$roleCode,
            'cooperative_id' => $coopId,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    public function test_check_expiring_ocop_certificates_job_notifies_only_tenant_directors_with_product_name(): void
    {
        Notification::fake();

        $coopA = $this->createCoop('OCOPA');
        $coopB = $this->createCoop('OCOPB');

        $ownerA = $this->createUser('HTX_OWNER', $coopA->id);
        $preparerA = $this->createUser('OCOP_PREPARER', $coopA->id);
        $memberA = $this->createUser('HTX_MEMBER', $coopA->id);
        $ownerB = $this->createUser('HTX_OWNER', $coopB->id);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'QD148_JOB_'.Str::random(4),
            'name' => 'QĐ 148 Test',
            'status' => 'PUBLISHED',
        ]);

        $productA = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_code' => 'SP-JOB-A',
            'product_name' => 'Cà phê Arabica Cầu Đất',
            'category' => 'Đồ uống',
            'status' => 'ACTIVE',
        ]);

        $expiringApp = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_id' => $productA->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'OCOP-EXP-001',
            'status' => 'CERTIFIED',
            'completed_at' => now()->subMonths(34),
        ]);

        // Not expiring soon (completed 12 months ago)
        OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_id' => $productA->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'OCOP-FRESH-002',
            'status' => 'APPROVED',
            'completed_at' => now()->subMonths(12),
        ]);

        // Already past 36-month window
        OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopA->id,
            'product_id' => $productA->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'OCOP-OLD-003',
            'status' => 'CERTIFIED',
            'completed_at' => now()->subMonths(40),
        ]);

        (new CheckExpiringOcopCertificatesJob)->handle();

        Notification::assertSentTo($ownerA, ExpiringOcopNotification::class, function (ExpiringOcopNotification $n) use ($expiringApp, $ownerA) {
            $payload = $n->toDatabase($ownerA);

            return $payload['application_id'] === $expiringApp->id
                && $payload['type'] === 'OCOP_EXPIRING'
                && $payload['product_name'] === 'Cà phê Arabica Cầu Đất';
        });
        Notification::assertSentTo($preparerA, ExpiringOcopNotification::class);
        Notification::assertNotSentTo($memberA, ExpiringOcopNotification::class);
        Notification::assertNotSentTo($ownerB, ExpiringOcopNotification::class);
    }

    public function test_check_stale_pending_ics_logs_job_respects_cutoffs_and_tenant_isolation(): void
    {
        Notification::fake();

        $coopA = $this->createCoop('ICSA');
        $coopB = $this->createCoop('ICSB');
        $coopInactive = $this->createCoop('ICSINACT', 'INACTIVE');

        $officerA = $this->createUser('AGRICULTURE_OFFICER', $coopA->id);
        $ownerA = $this->createUser('HTX_OWNER', $coopA->id);
        $memberA = $this->createUser('HTX_MEMBER', $coopA->id);
        $ownerB = $this->createUser('HTX_OWNER', $coopB->id);
        $ownerInactive = $this->createUser('HTX_OWNER', $coopInactive->id);

        $makePlotSeason = function (CooperativeModel $coop, string $suffix): array {
            $unit = ProductionUnitModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coop->id,
                'unit_code' => 'PU-'.$suffix,
                'name' => 'Vùng '.$suffix,
                'crop' => 'Dâu tây',
                'area' => 2.5,
                'status' => 'ACTIVE',
            ]);
            $plot = FarmPlotModel::create([
                'id' => (string) Str::uuid(),
                'production_unit_id' => $unit->id,
                'plot_code' => 'PL-'.$suffix,
                'area' => 1.2,
                'status' => 'ACTIVE',
            ]);
            $season = CropSeasonModel::create([
                'id' => (string) Str::uuid(),
                'production_unit_id' => $unit->id,
                'name' => 'Mùa '.$suffix,
                'crop' => 'Dâu tây',
                'start_date' => now()->subMonth()->toDateString(),
                'expected_end_date' => now()->addMonths(2)->toDateString(),
                'status' => 'ACTIVE',
            ]);

            return [$plot, $season];
        };

        [$plotA, $seasonA] = $makePlotSeason($coopA, 'ICSA');
        [$plotB, $seasonB] = $makePlotSeason($coopB, 'ICSB');
        [$plotI, $seasonI] = $makePlotSeason($coopInactive, 'ICSI');

        $insertLog = function (CropSeasonModel $season, FarmPlotModel $plot, string $tier, int $hoursAgo): void {
            $id = (string) Str::uuid();
            FarmingLogModel::create([
                'id' => $id,
                'crop_season_id' => $season->id,
                'plot_id' => $plot->id,
                'activity_type' => 'SPRAYING',
                'activity_date' => now()->toDateString(),
                'status' => 'SUBMITTED',
                'ics_risk_tier' => $tier,
            ]);
            DB::table('farming_logs')
                ->where('id', $id)
                ->update(['created_at' => now()->subHours($hoursAgo)]);
        };

        // Tenant A: 1 stale RED (>12h), 1 stale YELLOW (>24h), 1 fresh RED (2h)
        $insertLog($seasonA, $plotA, 'RED', 14);
        $insertLog($seasonA, $plotA, 'YELLOW', 26);
        $insertLog($seasonA, $plotA, 'RED', 2);

        // Tenant B: only fresh logs (should NOT notify)
        $insertLog($seasonB, $plotB, 'RED', 4);
        $insertLog($seasonB, $plotB, 'YELLOW', 10);

        // Inactive tenant: stale log (should NOT notify)
        $insertLog($seasonI, $plotI, 'RED', 30);

        $notifiedCoops = (new CheckStalePendingIcsLogsJob)->handle();

        $this->assertSame(1, $notifiedCoops);
        Notification::assertSentTo($officerA, StaleIcsLogNotification::class, function (StaleIcsLogNotification $n) {
            return $n->staleRedCount === 1 && $n->staleYellowCount === 1;
        });
        Notification::assertSentTo($ownerA, StaleIcsLogNotification::class);
        Notification::assertNotSentTo($memberA, StaleIcsLogNotification::class);
        Notification::assertNotSentTo($ownerB, StaleIcsLogNotification::class);
        Notification::assertNotSentTo($ownerInactive, StaleIcsLogNotification::class);
    }

    public function test_check_effective_agrochemical_catalog_job_activates_only_due_scheduled_versions(): void
    {
        Queue::fake();

        $current = PesticideCatalogVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'TT_OLD_'.Str::random(4),
            'name' => 'Thông tư hiện hành',
            'effective_from' => now()->subMonths(6)->toDateString(),
            'status' => 'PUBLISHED',
        ]);

        $future = PesticideCatalogVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'TT_FUTURE_'.Str::random(4),
            'name' => 'Thông tư tương lai',
            'effective_from' => now()->addDays(10)->toDateString(),
            'status' => 'SCHEDULED',
        ]);

        // Only future scheduled version exists -> nothing activated
        $this->assertSame(0, (new CheckEffectiveAgrochemicalCatalogJob)->handle());
        $this->assertSame('SCHEDULED', $future->fresh()->status);
        $this->assertSame('PUBLISHED', $current->fresh()->status);

        // Create due scheduled version -> activates it and retires previous PUBLISHED
        $due = PesticideCatalogVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'TT_DUE_'.Str::random(4),
            'name' => 'Thông tư đến hạn',
            'effective_from' => now()->subDay()->toDateString(),
            'status' => 'SCHEDULED',
        ]);

        $activated = (new CheckEffectiveAgrochemicalCatalogJob)->handle();

        $this->assertSame(1, $activated);
        $this->assertSame('PUBLISHED', $due->fresh()->status);
        $this->assertSame('RETIRED', $current->fresh()->status);
        $this->assertSame('SCHEDULED', $future->fresh()->status);
        Queue::assertPushed(ScanInventoryRegulatoryJob::class, fn ($job) => $job->catalogVersionId === $due->id);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'AGROCHEM_CATALOG_PUBLISHED',
            'entity_id' => $due->id,
        ]);
    }
}
