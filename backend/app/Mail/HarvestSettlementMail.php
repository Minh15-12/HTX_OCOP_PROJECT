<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class HarvestSettlementMail extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public array $settlementData
    ) {}

    public function envelope(): Envelope
    {
        $voucher = $this->settlementData['voucher_number'] ?? '—';
        $coopName = $this->settlementData['cooperative_name'] ?? config('app.name', 'Hợp tác xã');

        return new Envelope(
            subject: "Thông Báo Quyết Toán Mùa Vụ & Cấn Trừ Nợ Nông Sản ({$voucher}) - {$coopName}"
        );
    }

    public function content(): Content
    {
        $portalBase = rtrim((string) config('app.url', ''), '/');

        return new Content(
            view: 'emails.harvest_settlement',
            with: [
                'cooperativeName' => $this->settlementData['cooperative_name'] ?? config('app.name', 'Hợp tác xã'),
                'cooperativeAddress' => $this->settlementData['cooperative_address'] ?? null,
                'cooperativeCode' => $this->settlementData['cooperative_code'] ?? null,
                'cooperativePhone' => $this->settlementData['cooperative_phone'] ?? null,
                'cooperativeEmail' => $this->settlementData['cooperative_email'] ?? null,
                'memberName' => $this->settlementData['member_name'] ?? 'Xã viên HTX',
                'voucherNumber' => $this->settlementData['voucher_number'] ?? '—',
                'seasonName' => $this->settlementData['season_name'] ?? '—',
                'productName' => $this->settlementData['product_name'] ?? 'Nông sản thu mua',
                'gradeAKg' => $this->settlementData['grade_a_kg'] ?? 0,
                'gradeBKg' => $this->settlementData['grade_b_kg'] ?? 0,
                'totalHarvestValue' => $this->settlementData['total_harvest_value'] ?? 0,
                'debtDeduction' => $this->settlementData['debt_deduction'] ?? 0,
                'coopFee' => $this->settlementData['coop_fee'] ?? 0,
                'coopFeeRateLabel' => $this->settlementData['coop_fee_rate_label'] ?? null,
                'netPayout' => $this->settlementData['net_payout'] ?? 0,
                'portalUrl' => ($portalBase !== '' ? $portalBase : '').'/finance',
            ]
        );
    }

    public function attachments(): array
    {
        return [];
    }
}
