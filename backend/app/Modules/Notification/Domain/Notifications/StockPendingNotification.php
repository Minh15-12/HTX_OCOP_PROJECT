<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class StockPendingNotification extends Notification
{
    use Queueable;

    public function __construct(
        public readonly string $documentType, // STOCK_ISSUE | STOCK_RECEIPT
        public readonly string $documentId,
        public readonly string $documentNumber,
        public readonly float $totalAmount,
        public readonly ?string $cropSeasonId = null,
        public readonly ?string $cropSeasonName = null,
        public readonly bool $isCredit = false,
        public readonly ?string $memberName = null
    ) {}

    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        $isIssue = $this->documentType === 'STOCK_ISSUE';
        $type = $isIssue ? 'STOCK_ISSUE_PENDING' : 'STOCK_RECEIPT_PENDING';
        $formattedAmount = number_format($this->totalAmount, 0, ',', '.').' đ';

        if ($isIssue) {
            $creditLabel = $this->isCredit ? 'xuất nợ ' : 'xuất kho ';
            $seasonLabel = $this->cropSeasonName ? " (Vụ: {$this->cropSeasonName})" : '';
            $memberLabel = $this->memberName ? " cho {$this->memberName}" : '';
            $title = $this->isCredit
                ? "Phiếu {$creditLabel}chờ duyệt{$seasonLabel}"
                : 'Phiếu xuất kho chờ phê duyệt';
            $message = "Phiếu [{$this->documentNumber}] đề nghị {$creditLabel}trị giá {$formattedAmount}{$memberLabel}{$seasonLabel} đang chờ Thủ kho/Kế toán kiểm tra và phê duyệt.";
            $actionUrl = "/inventory/materials?tab=issues&status=SUBMITTED&highlight={$this->documentId}";
        } else {
            $title = 'Phiếu nhập kho chờ phê duyệt';
            $message = "Phiếu nhập kho [{$this->documentNumber}] trị giá {$formattedAmount} đang chờ kiểm tra KCS và phê duyệt nhập tồn.";
            $actionUrl = "/inventory/materials?tab=receipts&status=SUBMITTED&highlight={$this->documentId}";
        }

        return [
            'type' => $type,
            'document_type' => $this->documentType,
            'issue_id' => $isIssue ? $this->documentId : null,
            'receipt_id' => !$isIssue ? $this->documentId : null,
            'document_number' => $this->documentNumber,
            'crop_season_id' => $this->cropSeasonId,
            'crop_season_name' => $this->cropSeasonName,
            'is_credit' => $this->isCredit,
            'total_amount' => $this->totalAmount,
            'title' => $title,
            'message' => $message,
            'action_url' => $actionUrl,
        ];
    }
}
