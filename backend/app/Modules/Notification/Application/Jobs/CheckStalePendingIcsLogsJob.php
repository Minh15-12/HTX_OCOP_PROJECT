<?php

namespace Modules\Notification\Application\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Schema;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Notification\Domain\Notifications\StaleIcsLogNotification;

/**
 * Reminds agriculture officers and cooperative owners when RED (>12h) or YELLOW (>24h)
 * field logs remain unverified, strictly scoped per cooperative tenant.
 */
class CheckStalePendingIcsLogsJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function handle(): int
    {
        if (!Schema::hasTable('farming_logs') || !Schema::hasColumn('farming_logs', 'ics_risk_tier')) {
            return 0;
        }

        $redCutoff = now()->subHours(12);
        $yellowCutoff = now()->subHours(24);
        $notifiedCoops = 0;

        $coops = CooperativeModel::where('status', 'ACTIVE')->get();

        foreach ($coops as $coop) {
            $baseQuery = FarmingLogModel::where('status', 'SUBMITTED')
                ->whereHas('cropSeason.productionUnit', function ($q) use ($coop) {
                    $q->withoutGlobalScope('tenant')->where('cooperative_id', $coop->id);
                });

            $staleRedCount = (clone $baseQuery)
                ->where('ics_risk_tier', 'RED')
                ->where('created_at', '<=', $redCutoff)
                ->count();

            $staleYellowCount = (clone $baseQuery)
                ->where('ics_risk_tier', 'YELLOW')
                ->where('created_at', '<=', $yellowCutoff)
                ->count();

            if ($staleRedCount === 0 && $staleYellowCount === 0) {
                continue;
            }

            $officers = UserModel::where('cooperative_id', $coop->id)
                ->whereHas('roles', function ($q) {
                    $q->whereIn('code', ['AGRICULTURE_OFFICER', 'HTX_OWNER', 'HTX_DIRECTOR']);
                })
                ->get();

            if ($officers->isEmpty()) {
                continue;
            }

            $notification = new StaleIcsLogNotification(
                cooperativeId: $coop->id,
                staleRedCount: $staleRedCount,
                staleYellowCount: $staleYellowCount
            );

            foreach ($officers as $officer) {
                $officer->notify(clone $notification);
            }

            $notifiedCoops++;
        }

        return $notifiedCoops;
    }
}
