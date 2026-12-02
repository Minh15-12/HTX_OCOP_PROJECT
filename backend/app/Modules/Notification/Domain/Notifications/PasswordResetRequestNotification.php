<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class PasswordResetRequestNotification extends Notification
{
    use Queueable;

    public function __construct(
        public string $requestId,
        public string $targetUserId,
        public string $username,
        public string $fullName,
        public ?string $cooperativeId = null
    ) {}

    public function via($notifiable): array
    {
        return ['database'];
    }

    public function toDatabase($notifiable): array
    {
        return [
            'type' => 'PASSWORD_RESET_REQUEST',
            'title' => 'Yêu cầu đặt lại mật khẩu',
            'message' => "Tài khoản {$this->username} ({$this->fullName}) vừa gửi yêu cầu cấp lại mật khẩu.",
            'request_id' => $this->requestId,
            'user_id' => $this->targetUserId,
            'username' => $this->username,
            'cooperative_id' => $this->cooperativeId,
        ];
    }
}
