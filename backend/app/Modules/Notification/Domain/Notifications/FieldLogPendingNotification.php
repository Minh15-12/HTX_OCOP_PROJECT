<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;

class FieldLogPendingNotification extends Notification
{
    use Queueable;

    public function __construct(
        public FarmingLogModel $log,
        public ?string $plotCode = null,
        public ?string $performerName = null,
        public int $tankMixCount = 0,
        public ?string $icsRiskTier = null
    ) {}

    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        $plotLabel = $this->plotCode ?: ($this->log->plot?->plot_code ?? 'Thửa đất');
        $dateLabel = $this->log->activity_date ? $this->log->activity_date->format('d/m/Y') : '';
        $flags = [];
        if ($this->log->is_backdated) {
            $flags[] = 'Ghi lùi quá hạn';
        }
        if ($this->log->is_gps_verified === false) {
            $flags[] = 'GPS lệch ranh giới';
        }
        if ($this->tankMixCount > 1) {
            $flags[] = "Phối trộn {$this->tankMixCount} thuốc";
        }
        if ($this->log->compatibility_status === 'CRITICAL_CONFLICT') {
            $flags[] = 'Xung đột pha trộn ĐỎ';
        }
        $flagSuffix = !empty($flags) ? ' ('.implode(', ', $flags).')' : '';
        $who = $this->performerName ? " bởi {$this->performerName}" : '';
        $tier = $this->icsRiskTier ?: ($this->log->ics_risk_tier ?? 'YELLOW');
        $prefix = $tier === 'RED' ? '[KHẨN - LUỒNG ĐỎ] ' : '';

        return [
            'type' => 'FIELD_LOG_PENDING',
            'title' => "{$prefix}Tác vụ ngoài đồng mới chờ hậu kiểm: {$plotLabel}",
            'log_id' => $this->log->id,
            'plot_id' => $this->log->plot_id,
            'plot_code' => $plotLabel,
            'crop_season_id' => $this->log->crop_season_id,
            'activity_type' => $this->log->activity_type,
            'activity_date' => $this->log->activity_date?->format('Y-m-d'),
            'ics_risk_tier' => $tier,
            'is_urgent' => $tier === 'RED',
            'is_backdated' => (bool) $this->log->is_backdated,
            'is_gps_verified' => (bool) $this->log->is_gps_verified,
            'tank_mix_count' => $this->tankMixCount,
            'action_url' => '/agriculture/logs?tab=all_logs&ics=SUBMITTED'.($tier === 'RED' ? '&tier=RED' : ''),
            'message' => "{$prefix}Nhật ký {$this->log->activity_type} tại thửa {$plotLabel} ngày {$dateLabel}{$who} đang chờ hậu kiểm ICS{$flagSuffix}.",
        ];
    }
}
