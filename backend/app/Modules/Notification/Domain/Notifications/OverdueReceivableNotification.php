<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;

class OverdueReceivableNotification extends Notification
{
    use Queueable;

    public function __construct(
        public ReceivablePayableModel $receivable,
        public int $overdueDays
    ) {}

    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        $partner = $this->receivable->counterparty_name ?? 'Đối tác';
        $amount = (float) ($this->receivable->outstanding_amount ?? $this->receivable->original_amount ?? 0);
        $amountStr = number_format($amount, 0, ',', '.') . ' ₫';

        return [
            'type' => 'OVERDUE_RECEIVABLE',
            'title' => 'Cảnh báo công nợ phải thu quá hạn',
            'receivable_id' => $this->receivable->id,
            'debt_code' => $this->receivable->debt_code,
            'partner_name' => $partner,
            'amount' => $amount,
            'overdue_days' => $this->overdueDays,
            'due_date' => $this->receivable->due_date ? date('d/m/Y', strtotime($this->receivable->due_date)) : '',
            'message' => "Khoản công nợ phải thu {$this->receivable->debt_code} của {$partner} trị giá {$amountStr} đã quá hạn {$this->overdueDays} ngày. Đề nghị bộ phận kế toán thực hiện đôn đốc thu hồi.",
        ];
    }
}
