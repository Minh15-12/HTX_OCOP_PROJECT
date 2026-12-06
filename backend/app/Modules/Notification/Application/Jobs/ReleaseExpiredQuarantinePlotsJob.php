<?php

namespace Modules\Notification\Application\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PhiCalculationModel;

class ReleaseExpiredQuarantinePlotsJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function handle(): int
    {
        $today = now()->toDateString();

        // 1. Mark expired PhiCalculation rows COMPLETED (instead of mutating DB on GET requests)
        PhiCalculationModel::whereIn('status', ['ACTIVE', 'ISOLATED'])
            ->whereDate('safety_date', '<', $today)
            ->update(['status' => 'COMPLETED']);

        // 2. Release farm plots whose quarantine_until has passed and have no other active PHI records
        $plots = FarmPlotModel::with('productionUnit')
            ->where('status', 'IN_QUARANTINE')
            ->whereNotNull('quarantine_until')
            ->whereDate('quarantine_until', '<', $today)
            ->get();

        $releasedCount = 0;

        foreach ($plots as $plot) {
            $hasRemainingActivePhi = PhiCalculationModel::whereIn('status', ['ACTIVE', 'ISOLATED'])
                ->whereDate('safety_date', '>=', $today)
                ->whereHas('farmingLog', function ($q) use ($plot) {
                    $q->where('plot_id', $plot->id)->where('status', '!=', 'REJECTED');
                })
                ->exists();

            if ($hasRemainingActivePhi) {
                continue;
            }

            DB::transaction(function () use ($plot, &$releasedCount) {
                $locked = FarmPlotModel::where('id', $plot->id)->lockForUpdate()->first();
                if ($locked && $locked->status === 'IN_QUARANTINE') {
                    $locked->update([
                        'status' => 'ACTIVE',
                        'quarantine_until' => null,
                    ]);
                    $releasedCount++;
                }
            });
        }

        return $releasedCount;
    }
}
