<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;

class QuarantinePlotNotification extends Notification
{
    use Queueable;

    public function __construct(
        public FarmPlotModel $plot,
        public string $quarantineUntil,
        public ?string $reason = null
    ) {}

    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        $areaStr = $this->plot->area ? number_format((float) $this->plot->area, 0, ',', '.') . ' m²' : '';

        return [
            'type' => 'VIETGAP_PHI_QUARANTINE',
            'title' => 'Cảnh báo cách ly thuốc BVTV (VietGAP PHI)',
            'plot_id' => $this->plot->id,
            'plot_code' => $this->plot->plot_code,
            'area' => $this->plot->area,
            'quarantine_until' => $this->quarantineUntil,
            'reason' => $this->reason ?? 'Phun thuốc bảo vệ thực vật định kỳ',
            'message' => "Thửa đất {$this->plot->plot_code} ({$areaStr}) đang cách ly an toàn VietGAP PHI đến ngày {$this->quarantineUntil}. Nghiêm cấm thu hoạch trước hạn theo TCVN 11892-1:2017.",
        ];
    }
}
