<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;
use Modules\Cooperative\Infrastructure\Persistence\Models\MeetingModel;

class UpcomingMeetingNotification extends Notification
{
    use Queueable;

    public function __construct(
        public MeetingModel $meeting
    ) {}

    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        $dateStr = $this->meeting->meeting_date ? date('d/m/Y', strtotime($this->meeting->meeting_date)) : 'Sắp diễn ra';

        return [
            'type' => 'UPCOMING_MEETING',
            'title' => 'Nhắc lịch họp Đại hội / Hội đồng quản trị',
            'meeting_id' => $this->meeting->id,
            'meeting_title' => $this->meeting->title,
            'meeting_type' => $this->meeting->meeting_type,
            'meeting_date' => $dateStr,
            'message' => "Cuộc họp \"{$this->meeting->title}\" ({$this->meeting->meeting_type}) dự kiến tổ chức vào ngày {$dateStr}. Đề nghị các bộ phận hoàn tất chuẩn bị tài liệu và triệu tập đại biểu.",
        ];
    }
}
