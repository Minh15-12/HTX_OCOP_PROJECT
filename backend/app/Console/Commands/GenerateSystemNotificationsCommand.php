<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Modules\Notification\Application\Services\SystemNotificationGeneratorService;

class GenerateSystemNotificationsCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'htx:generate-notifications {--tenant= : Cooperative ID để quét dữ liệu cụ thể}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Quét dữ liệu thực tế 5 phân hệ (VietGAP PHI, Kho, OCOP, Tài chính, Họp) và sinh thông báo vào bảng notifications';

    public function __construct(
        protected SystemNotificationGeneratorService $generatorService
    ) {
        parent::__construct();
    }

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $this->info('==========================================================================');
        $this->info(' QUÉT DỮ LIỆU & SINH THÔNG BÁO TÁC NGHIỆP HTX-OCOP (5 PHÂN HỆ CỐT LÕI)');
        $this->info('==========================================================================');

        $tenantId = $this->option('tenant');
        if ($tenantId) {
            $this->line("-> Giới hạn phạm vi HTX: <comment>{$tenantId}</comment>");
        } else {
            $this->line('-> Phạm vi: <comment>Toàn bộ hệ thống</comment>');
        }

        $result = $this->generatorService->generateNotifications($tenantId);

        $this->newLine();
        $this->table(
            ['Phân hệ nghiệp vụ', 'Số lượng thông báo đã sinh'],
            [
                ['🌾 Nông nghiệp (VietGAP PHI)', $result['stats']['quarantine_phi'] ?? 0],
                ['📦 Kho vật tư (Tồn kho thấp)', $result['stats']['low_stock'] ?? 0],
                ['💰 Tài chính (Công nợ quá hạn)', $result['stats']['overdue_receivables'] ?? 0],
                ['📅 Điều hành (Lịch họp 7 ngày)', $result['stats']['upcoming_meetings'] ?? 0],
                ['⭐ OCOP (Hạn 36 tháng)', $result['stats']['expiring_ocop'] ?? 0],
            ]
        );

        $this->info("Tổng cộng: {$result['total_generated']} thông báo được tạo mới cho {$result['target_users_count']} người dùng.");
        $this->info('Hoàn tất!');

        return Command::SUCCESS;
    }
}
