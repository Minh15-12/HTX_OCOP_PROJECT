<?php

namespace Modules\Inventory\Application\Services;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;
use Modules\Notification\Domain\Notifications\StockPendingNotification;

class StockPendingNotifier
{
    public const APPROVER_ROLE_CODES = [
        'STOREKEEPER',
        'HTX_OWNER',
        'HTX_DIRECTOR',
    ];

    /**
     * Resolve active users who are authorized to approve stock documents (and optionally
     * active accountants for credit-issue debt tracking), excluding the creator / submitter
     * to honor Separation of Duties (SoD).
     *
     * @param  string|array<int, string|null>|null  $excludeUserIds
     */
    public function resolveApprovers(
        string $cooperativeId,
        string|array|null $excludeUserIds = null,
        bool $includeAccountant = false
    ): Collection {
        $roleCodes = self::APPROVER_ROLE_CODES;
        if ($includeAccountant) {
            $roleCodes[] = 'ACCOUNTANT';
        }

        $query = UserModel::query()
            ->where('cooperative_id', $cooperativeId)
            ->where('status', 'ACTIVE')
            ->whereDoesntHave('roles', fn ($rq) => $rq->where('code', 'SYSTEM_ADMIN'))
            ->where(function ($q) use ($roleCodes) {
                $q->whereHas('roles', fn ($rq) => $rq->whereIn('code', $roleCodes))
                    ->orWhereHas('roles.permissions', fn ($pq) => $pq->where('code', 'STOCK.APPROVE'));
            });

        $excluded = array_values(array_unique(array_filter(
            is_array($excludeUserIds) ? $excludeUserIds : [$excludeUserIds],
            fn ($id) => is_string($id) && $id !== ''
        )));

        if (!empty($excluded)) {
            $query->whereNotIn('id', $excluded);
        }

        return $query->limit(25)->get();
    }

    public function notifyIssueSubmitted(StockIssueModel $issue, ?string $excludeUserId = null): int
    {
        try {
            $issue->loadMissing(['cropSeason', 'member']);
            $recipients = $this->resolveApprovers(
                cooperativeId: $issue->cooperative_id,
                excludeUserIds: [$excludeUserId, $issue->created_by],
                includeAccountant: (bool) $issue->is_credit
            );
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
            $recipients = $this->resolveApprovers(
                cooperativeId: $receipt->cooperative_id,
                excludeUserIds: [$excludeUserId, $receipt->created_by]
            );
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

    public function notifyCountCompleted(StockCountModel $count, ?string $excludeUserId = null): int
    {
        try {
            $recipients = $this->resolveApprovers(
                cooperativeId: $count->cooperative_id,
                excludeUserIds: [$excludeUserId, $count->created_by]
            );
            if ($recipients->isEmpty()) {
                return 0;
            }

            $notification = new StockPendingNotification(
                documentType: 'STOCK_COUNT',
                documentId: $count->id,
                documentNumber: $count->count_number,
                totalAmount: 0.0
            );

            return $this->dispatchToRecipients($recipients, $notification, $count->id);
        } catch (\Throwable $e) {
            Log::warning('Không thể gửi thông báo phiếu kiểm kê chờ duyệt: '.$e->getMessage());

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
