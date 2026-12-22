<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;

class FieldLogRejectedNotification extends Notification
{
    use Queueable;

    public function __construct(
        public FarmingLogModel $log,
        public string $rejectionReason,
        public ?string $plotCode = null,
        public ?string $verifierName = null
    ) {}

    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        $plotLabel = $this->plotCode ?: ($this->log->plot?->plot_code ?? 'Thửa đất');
        $dateLabel = $this->log->activity_date ? $this->log->activity_date->format('d/m/Y') : '';
        $who = $this->verifierName ? " ({$this->verifierName})" : '';

        return [
            'type' => 'FIELD_LOG_REJECTED',
            'title' => "Nhật ký thửa {$plotLabel} cần sửa lại",
            'log_id' => $this->log->id,
            'plot_id' => $this->log->plot_id,
            'plot_code' => $plotLabel,
            'crop_season_id' => $this->log->crop_season_id,
            'activity_type' => $this->log->activity_type,
            'activity_date' => $this->log->activity_date?->format('Y-m-d'),
            'rejection_reason' => $this->rejectionReason,
            'is_urgent' => true,
            'action_url' => '/agriculture/field-entry',
            'message' => "Kỹ thuật viên{$who} yêu cầu sửa lại nhật ký ngày {$dateLabel} tại thửa {$plotLabel}: {$this->rejectionReason}",
        ];
    }
}
