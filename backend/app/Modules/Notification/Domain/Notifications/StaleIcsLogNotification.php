<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class StaleIcsLogNotification extends Notification
{
    use Queueable;

    public function __construct(
        public string $cooperativeId,
        public int $staleRedCount,
        public int $staleYellowCount
    ) {}

    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        $parts = [];
        if ($this->staleRedCount > 0) {
            $parts[] = "{$this->staleRedCount} nhật ký Luồng Đỏ (>12h)";
        }
        if ($this->staleYellowCount > 0) {
            $parts[] = "{$this->staleYellowCount} nhật ký Luồng Vàng (>24h)";
        }

        $summary = implode(' và ', $parts);

        return [
            'type' => 'STALE_ICS_LOGS_REMINDER',
            'cooperative_id' => $this->cooperativeId,
            'stale_red_count' => $this->staleRedCount,
            'stale_yellow_count' => $this->staleYellowCount,
            'title' => 'Nhắc hậu kiểm nhật ký canh tác quá hạn ICS',
            'action_url' => '/agriculture/logs?tab=all_logs&ics=SUBMITTED',
            'message' => "Hiện có {$summary} đang chờ thẩm định nội bộ ICS. Vui lòng kiểm tra sớm để bảo đảm tiến độ cách ly PHI & truy xuất nguồn gốc.",
        ];
    }
}
