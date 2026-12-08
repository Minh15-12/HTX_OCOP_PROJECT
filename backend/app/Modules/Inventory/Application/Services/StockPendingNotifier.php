<?php

namespace Modules\Inventory\Application\Services;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;
use Modules\Notification\Domain\Notifications\StockPendingNotification;

class StockPendingNotifier
{
    public const APPROVER_ROLE_CODES = [
        'STOREKEEPER',
        'ACCOUNTANT',
        'HTX_OWNER',
        'HTX_DIRECTOR',
        'ADMIN',
        'SYSTEM_ADMIN',
    ];

    public function resolveApprovers(string $cooperativeId, ?string $excludeUserId = null): Collection
    {
        $query = UserModel::query()
            ->where('cooperative_id', $cooperativeId)
            ->where(function ($q) {
                $q->whereHas('roles', fn ($rq) => $rq->whereIn('code', self::APPROVER_ROLE_CODES))
                    ->orWhereHas('roles.permissions', fn ($pq) => $pq->whereIn('code', ['STOCK.APPROVE', 'INVENTORY.UPDATE']));
            });

        if ($excludeUserId) {
            $query->where('id', '!=', $excludeUserId);
        }

        return $query->limit(25)->get();
    }

    public function notifyIssueSubmitted(StockIssueModel $issue, ?string $excludeUserId = null): int
    {
        try {
            $issue->loadMissing(['cropSeason', 'member']);
            $recipients = $this->resolveApprovers($issue->cooperative_id, $excludeUserId);
            if ($recipients->isEmpty()) {
                return 0;
            }

            $notification = new StockPendingNotification(
                documentType: 'STOCK_ISSUE',
                documentId: $issue->id,
                documentNumber: $issue->issue_number,
                totalAmount: (float) $issue->total_amount,
                cropSeasonId: $issue->crop_season_id,
                cropSeasonName: $issue->cropSeason?->name,
                isCredit: (bool) $issue->is_credit,
                memberName: $issue->member?->identity_information['full_name'] ?? $issue->member?->member_code
            );

            return $this->dispatchToRecipients($recipients, $notification, $issue->id);
        } catch (\Throwable $e) {
            Log::warning('Không thể gửi thông báo phiếu xuất kho chờ duyệt: '.$e->getMessage());

            return 0;
        }
    }

    public function notifyReceiptSubmitted(StockReceiptModel $receipt, ?string $excludeUserId = null): int
    {
        try {
            $recipients = $this->resolveApprovers($receipt->cooperative_id, $excludeUserId);
            if ($recipients->isEmpty()) {
                return 0;
            }

            $notification = new StockPendingNotification(
                documentType: 'STOCK_RECEIPT',
                documentId: $receipt->id,
                documentNumber: $receipt->receipt_number,
                totalAmount: (float) $receipt->total_amount
            );

            return $this->dispatchToRecipients($recipients, $notification, $receipt->id);
        } catch (\Throwable $e) {
            Log::warning('Không thể gửi thông báo phiếu nhập kho chờ duyệt: '.$e->getMessage());

            return 0;
        }
    }

    private function dispatchToRecipients(Collection $recipients, StockPendingNotification $notification, string $documentId): int
    {
        $sent = 0;
        foreach ($recipients as $user) {
            $alreadyPending = $user->unreadNotifications()
                ->where('created_at', '>=', Carbon::now()->subHours(24))
                ->where('data', 'like', '%'.$documentId.'%')
                ->exists();

            if (!$alreadyPending) {
                $user->notify(clone $notification);
                $sent++;
            }
        }

        return $sent;
    }
}
