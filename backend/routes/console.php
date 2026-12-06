<?php

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;
use Modules\Audit\Application\Services\AuditQueryService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Notification\Application\Jobs\CheckExpiringOcopCertificatesJob;
use Modules\Notification\Application\Jobs\CheckLowStockInventoryJob;
use Modules\Notification\Application\Jobs\CheckOverdueCapitalJob;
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

    return $hasFailure ? 1 : 0;
})->purpose('Verify SHA-256 tamper-evident audit hash chain integrity across cooperatives');

// Scheduled background tasks (run daily)
Schedule::job(new ReleaseExpiredQuarantinePlotsJob)->dailyAt('00:05');
Schedule::job(new CheckOverdueCapitalJob)->dailyAt('06:00');
Schedule::job(new CheckExpiringOcopCertificatesJob)->dailyAt('06:15');
Schedule::job(new CheckLowStockInventoryJob)->dailyAt('06:30');
Schedule::command('audit:verify-chain')->dailyAt('02:00');
Schedule::command('sanctum:prune-expired --hours=24')->daily();
