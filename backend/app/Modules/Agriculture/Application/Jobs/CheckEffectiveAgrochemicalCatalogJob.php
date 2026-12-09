<?php

namespace Modules\Agriculture\Application\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Daily scheduled job that activates scheduled agrochemical circular versions
 * once their effective_from date has arrived.
 */
class CheckEffectiveAgrochemicalCatalogJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function handle(): int
    {
        if (!Schema::hasTable('pesticide_catalog_versions')) {
            return 0;
        }

        $today = now()->toDateString();
        $dueVersionIds = DB::table('pesticide_catalog_versions')
            ->where('status', 'SCHEDULED')
            ->whereDate('effective_from', '<=', $today)
            ->orderBy('effective_from')
            ->pluck('id');

        if ($dueVersionIds->isEmpty()) {
            return 0;
        }

        $catalogServiceClass = 'Modules\\Agriculture\\Application\\Services\\AgrochemicalCatalogService';
        if (class_exists($catalogServiceClass)) {
            $service = app($catalogServiceClass);
            $activated = 0;
            foreach ($dueVersionIds as $versionId) {
                $service->publishVersion((string) $versionId, null);
                $activated++;
            }

            return $activated;
        }

        return 0;
    }
}
