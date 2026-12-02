<?php

namespace Modules\Notification\Domain\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class ResetPasswordMailNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public string $token,
        public string $email,
        public string $fullName
    ) {}

    public function via($notifiable): array
    {
        return ['mail'];
    }

    public function toMail($notifiable): MailMessage
    {
        $frontendUrl = rtrim((string) config('app.frontend_url', 'http://localhost:3001'), '/');
        $resetUrl = $frontendUrl.'/auth/reset-password?token='.urlencode($this->token).'&email='.urlencode($this->email);

        return (new MailMessage)
            ->subject('[HTX-OCOP] Yêu cầu đặt lại mật khẩu tài khoản')
            ->greeting("Xin chào {$this->fullName},")
            ->line('Hệ thống Quản lý Hợp tác xã & Hồ sơ OCOP đã nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.')
            ->action('Đặt lại mật khẩu ngay', $resetUrl)
            ->line('Liên kết này chỉ có hiệu lực trong vòng 15 phút và chỉ sử dụng được một lần.')
            ->line('Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này hoặc báo cho Quản trị viên HTX.');
    }
}
