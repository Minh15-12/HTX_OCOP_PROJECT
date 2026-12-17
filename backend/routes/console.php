<?php

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Modules\Agriculture\Application\Jobs\CheckEffectiveAgrochemicalCatalogJob;
use Modules\Audit\Application\Services\AuditQueryService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Notification\Application\Jobs\CheckExpiringOcopCertificatesJob;
use Modules\Notification\Application\Jobs\CheckLowStockInventoryJob;
use Modules\Notification\Application\Jobs\CheckOverdueCapitalJob;
use Modules\Notification\Application\Jobs\CheckStalePendingIcsLogsJob;
use Modules\Notification\Application\Jobs\ReleaseExpiredQuarantinePlotsJob;

Artisan::command('inspire', function () {
    $this->comment('HTX-OCOP Management System Bootstrap Ready');
})->purpose('Display an inspiring quote');

Artisan::command('app:check-overdue-capital', function () {
    (new CheckOverdueCapitalJob)->handle();
    $this->info('Checked overdue capital commitments.');
})->purpose('Check and notify overdue member capital contributions (6-month rule)');

Artisan::command('app:check-expiring-ocop', function () {
    (new CheckExpiringOcopCertificatesJob)->handle();
    $this->info('Checked expiring OCOP certificates (33-36 month window).');
})->purpose('Notify cooperative leaders before OCOP 36-month certificates expire');

Artisan::command('app:check-low-stock', function () {
    (new CheckLowStockInventoryJob)->handle();
    $this->info('Checked low-stock warehouse thresholds.');
})->purpose('Check inventory stock balances against material reorder thresholds');

Artisan::command('app:release-expired-quarantines', function () {
    $count = (new ReleaseExpiredQuarantinePlotsJob)->handle();
    $this->info("Released {$count} farm plot(s) from expired PHI quarantine.");
})->purpose('Transition farm plots whose PHI quarantine_until has expired back to ACTIVE');

Artisan::command('app:activate-scheduled-agrochem-catalog', function () {
    $count = (new CheckEffectiveAgrochemicalCatalogJob)->handle();
    $this->info("Activated {$count} scheduled agrochemical catalog version(s).");
})->purpose('Publish scheduled agrochemical catalog versions whose effective_from date has arrived');

Artisan::command('app:check-stale-ics-logs', function () {
    $count = (new CheckStalePendingIcsLogsJob)->handle();
    $this->info("Sent stale ICS log reminders for {$count} cooperative(s).");
})->purpose('Notify cooperative officers when RED/YELLOW farming logs remain pending beyond SLA');

Artisan::command('audit:verify-chain {--cooperative= : Specific cooperative UUID}', function (AuditQueryService $auditQueryService) {
    $coopOpt = $this->option('cooperative');
    $coops = $coopOpt
        ? CooperativeModel::where('id', $coopOpt)->get()
        : CooperativeModel::all();

    if ($coops->isEmpty()) {
        $result = $auditQueryService->verifyHashChain(null);
        $this->line(json_encode($result, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));

        return $result['is_valid'] ? 0 : 1;
    }

    $hasFailure = false;
    foreach ($coops as $coop) {
        $res = $auditQueryService->verifyHashChain($coop->id);
        $status = $res['is_valid'] ? 'VALID' : 'TAMPERED';
        $this->line("[{$coop->cooperative_code}] {$status} ({$res['verified_continuous_blocks']}/{$res['total_blocks_checked']} blocks)");
        if (!$res['is_valid']) {
            $hasFailure = true;
            foreach ($res['anomalies'] as $anomaly) {
                $this->error("  -> {$anomaly['anomaly_type']} on {$anomaly['event_id']}: {$anomaly['description']}");
            }
        }
    }

    if (!$coopOpt) {
        $globalRes = $auditQueryService->verifyHashChain(null, true);
        if ($globalRes['total_blocks_checked'] > 0) {
            $status = $globalRes['is_valid'] ? 'VALID' : 'TAMPERED';
            $this->line("[GLOBAL] {$status} ({$globalRes['verified_continuous_blocks']}/{$globalRes['total_blocks_checked']} blocks)");
            if (!$globalRes['is_valid']) {
                $hasFailure = true;
                foreach ($globalRes['anomalies'] as $anomaly) {
                    $this->error("  -> {$anomaly['anomaly_type']} on {$anomaly['event_id']}: {$anomaly['description']}");
                }
            }
        }
    }

    return $hasFailure ? 1 : 0;
})->purpose('Verify SHA-256 tamper-evident audit hash chain integrity across cooperatives');

// Scheduled background tasks (run daily)
Schedule::job(new CheckEffectiveAgrochemicalCatalogJob)->dailyAt('00:01');
Schedule::job(new ReleaseExpiredQuarantinePlotsJob)->dailyAt('00:05');
Schedule::job(new CheckOverdueCapitalJob)->dailyAt('06:00');
Schedule::job(new CheckExpiringOcopCertificatesJob)->dailyAt('06:15');
Schedule::job(new CheckLowStockInventoryJob)->dailyAt('06:30');
Schedule::job(new CheckStalePendingIcsLogsJob)->dailyAt('07:00');
Schedule::command('audit:verify-chain')->dailyAt('02:00');
Schedule::command('sanctum:prune-expired --hours=24')->daily();
