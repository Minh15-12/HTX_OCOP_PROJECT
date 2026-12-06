<?php

namespace Modules\Notification\Application\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Notification\Domain\Notifications\OverdueCapitalNotification;

class CheckOverdueCapitalJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function handle(): void
    {
        $today = now()->format('Y-m-d');

        $members = MemberModel::withoutTenantScope()
            ->where('status', 'ACTIVE')
            ->whereNotNull('commitment_deadline')
            ->whereDate('commitment_deadline', '<', $today)
            ->get();

        foreach ($members as $member) {
            $totalContributed = (float) DB::table('capital_contributions')
                ->where('member_id', $member->id)
                ->whereIn('status', ['PAID', 'APPROVED', 'COMPLETED'])
                ->sum('amount');

            $deficit = (float) $member->committed_capital - $totalContributed;

            if ($deficit > 0) {
                $directors = UserModel::whereHas('roles', function ($q) {
                    $q->whereIn('code', ['HTX_DIRECTOR', 'HTX_OWNER', 'ACCOUNTANT']);
                })->where('cooperative_id', $member->cooperative_id)->get();

                foreach ($directors as $director) {
                    $director->notify(new OverdueCapitalNotification($member, $deficit));
                }
            }
        }
    }
}
