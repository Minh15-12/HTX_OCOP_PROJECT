<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class MemberApprovedMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public array $memberData
    ) {}

    public function envelope(): Envelope
    {
        $coopName = $this->memberData['cooperative_name'] ?? config('app.name', 'Hợp tác xã');

        return new Envelope(
            subject: "Chúc Mừng Kết Nạp Xã Viên Chính Thức - {$coopName}"
        );
    }

    public function content(): Content
    {
        $portalBase = rtrim((string) config('app.url', ''), '/');

        return new Content(
            view: 'emails.member_approved',
            with: [
                'cooperativeName' => $this->memberData['cooperative_name'] ?? config('app.name', 'Hợp tác xã'),
                'cooperativeAddress' => $this->memberData['cooperative_address'] ?? null,
                'cooperativeCode' => $this->memberData['cooperative_code'] ?? null,
                'cooperativePhone' => $this->memberData['cooperative_phone'] ?? null,
                'cooperativeEmail' => $this->memberData['cooperative_email'] ?? null,
                'memberCode' => $this->memberData['member_code'] ?? '—',
                'memberName' => $this->memberData['full_name'] ?? 'Xã viên HTX',
                'memberType' => $this->memberData['member_type_label'] ?? 'Xã viên HTX',
                'joinDate' => $this->memberData['join_date'] ?? date('d/m/Y'),
                'contributedCapital' => $this->memberData['contributed_capital'] ?? 0,
                'ownershipPercentage' => $this->memberData['ownership_percentage'] ?? 0,
                'creditLimit' => $this->memberData['credit_limit'] ?? 0,
                'portalUrl' => ($portalBase !== '' ? $portalBase : '').'/members',
            ]
        );
    }

    public function attachments(): array
    {
        return [];
    }
}
