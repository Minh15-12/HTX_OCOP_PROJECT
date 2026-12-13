<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class OcopExpiringMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public array $ocopData
    ) {}

    public function envelope(): Envelope
    {
        $product = $this->ocopData['product_name'] ?? 'Sản phẩm OCOP';

        return new Envelope(
            subject: "CẢNH BÁO: Chứng Nhận OCOP Sản Phẩm [{$product}] Sắp Hết Hạn Hiệu Lực"
        );
    }

    public function content(): Content
    {
        $portalBase = rtrim((string) config('app.url', ''), '/');

        return new Content(
            view: 'emails.ocop_expiring',
            with: [
                'cooperativeName' => $this->ocopData['cooperative_name'] ?? config('app.name', 'Hợp tác xã'),
                'cooperativeAddress' => $this->ocopData['cooperative_address'] ?? null,
                'cooperativeCode' => $this->ocopData['cooperative_code'] ?? null,
                'cooperativePhone' => $this->ocopData['cooperative_phone'] ?? null,
                'cooperativeEmail' => $this->ocopData['cooperative_email'] ?? null,
                'productName' => $this->ocopData['product_name'] ?? 'Sản phẩm OCOP',
                'applicationNumber' => $this->ocopData['application_number'] ?? '—',
                'starRating' => $this->ocopData['star_rating'] ?? 0,
                'decisionNumber' => $this->ocopData['decision_number'] ?? '—',
                'expiryDate' => $this->ocopData['expiry_date'] ?? '—',
                'daysRemaining' => $this->ocopData['days_remaining'] ?? 0,
                'portalUrl' => ($portalBase !== '' ? $portalBase : '').'/ocop/dossiers',
            ]
        );
    }

    public function attachments(): array
    {
        return [];
    }
}
