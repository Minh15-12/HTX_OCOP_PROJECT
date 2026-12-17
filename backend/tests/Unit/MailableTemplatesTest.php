<?php

namespace Tests\Unit;

use App\Mail\HarvestSettlementMail;
use App\Mail\MemberApprovedMail;
use App\Mail\OcopExpiringMail;
use Illuminate\Foundation\Testing\TestCase;
use Illuminate\Support\Facades\File;

class MailableTemplatesTest extends TestCase
{
    public function test_mailables_use_dynamic_tenant_context_and_no_hardcoded_demo_fallbacks(): void
    {
        $compiledPath = config('view.compiled') ?: storage_path('framework/views');
        File::ensureDirectoryExists($compiledPath);
        if (!config('view.compiled')) {
            config()->set('view.compiled', $compiledPath);
            $this->app->forgetInstance('blade.compiler');
        }

        config()->set('app.name', 'HTX Nông nghiệp Mẫu');
        config()->set('app.url', 'https://htx-prod.example.vn');

        $settlement = new HarvestSettlementMail([
            'cooperative_name' => 'HTX Rau An Toàn Bình Minh',
            'cooperative_address' => 'Xã Hòa Bắc, Huyện Lâm Hà',
            'member_name' => 'Nguyễn Thị Lan',
            'voucher_number' => 'PC-2026-999',
            'season_name' => 'Vụ Hè Thu 2026',
            'product_name' => 'Cà chua Beef thủy canh',
            'grade_a_kg' => 500,
            'net_payout' => 12500000,
        ]);

        $this->assertStringContainsString('HTX Rau An Toàn Bình Minh', $settlement->envelope()->subject);
        $this->assertStringNotContainsString('Tân Tiến', $settlement->envelope()->subject);
        $settlementHtml = $settlement->render();
        $this->assertStringContainsString('HTX RAU AN TOÀN BÌNH MINH', $settlementHtml);
        $this->assertStringContainsString('https://htx-prod.example.vn/finance', $settlementHtml);
        $this->assertStringNotContainsString('Tân Tiến', $settlementHtml);
        $this->assertStringNotContainsString('Sweet Palermo', $settlementHtml);
        $this->assertStringNotContainsString('localhost:3000', $settlementHtml);

        $emptySettlement = (new HarvestSettlementMail([]))->render();
        $this->assertStringNotContainsString('35.156.250', $emptySettlement);
        $this->assertStringNotContainsString('5801458923', $emptySettlement);
        $this->assertStringNotContainsString('Đạ Sar', $emptySettlement);

        $approved = new MemberApprovedMail([
            'cooperative_name' => 'HTX Chè Thái Nguyên',
            'member_code' => 'TV-088',
            'full_name' => 'Trần Văn Hùng',
            'contributed_capital' => 25000000,
        ]);
        $this->assertStringContainsString('HTX Chè Thái Nguyên', $approved->envelope()->subject);
        $approvedHtml = $approved->render();
        $this->assertStringContainsString('https://htx-prod.example.vn/members', $approvedHtml);
        $this->assertStringNotContainsString('Tân Tiến', $approvedHtml);
        $this->assertStringNotContainsString('4.65%', (new MemberApprovedMail([]))->render());

        $expiring = new OcopExpiringMail([
            'cooperative_name' => 'HTX Trà Sơn La',
            'product_name' => 'Trà Shan Tuyết',
            'application_number' => 'OCOP-SL-01',
            'star_rating' => 3,
            'days_remaining' => 30,
        ]);
        $expiringHtml = $expiring->render();
        $this->assertStringContainsString('QĐ 1489/QĐ-TTg', $expiringHtml);
        $this->assertStringContainsString('https://htx-prod.example.vn/ocop/dossiers', $expiringHtml);
        $this->assertStringNotContainsString('Sweet Palermo', $expiringHtml);
        $this->assertStringNotContainsString('localhost:3000', $expiringHtml);
    }
}
