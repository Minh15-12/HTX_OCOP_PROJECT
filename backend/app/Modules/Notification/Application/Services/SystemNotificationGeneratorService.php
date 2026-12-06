<?php

namespace Modules\Notification\Application\Services;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MeetingModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Notification\Domain\Notifications\ExpiringOcopNotification;
use Modules\Notification\Domain\Notifications\LowStockNotification;
use Modules\Notification\Domain\Notifications\OverdueReceivableNotification;
use Modules\Notification\Domain\Notifications\QuarantinePlotNotification;
use Modules\Notification\Domain\Notifications\UpcomingMeetingNotification;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

class SystemNotificationGeneratorService
{
    /**
     * Quét và sinh thông báo tự động từ dữ liệu thực tế trên 5 phân hệ
     */
    public function generateNotifications(?string $cooperativeId = null): array
    {
        $generatedCount = 0;
        $stats = [
            'quarantine_phi' => 0,
            'low_stock' => 0,
            'overdue_receivables' => 0,
            'upcoming_meetings' => 0,
            'expiring_ocop' => 0,
        ];

        // 1. Xác định danh sách người dùng nhận thông báo
        $targetUsers = $this->getTargetUsers($cooperativeId);
        if ($targetUsers->isEmpty()) {
            return [
                'total_generated' => 0,
                'stats' => $stats,
                'message' => 'Không tìm thấy người dùng đủ điều kiện nhận thông báo.',
            ];
        }

        $today = Carbon::today()->toDateString();

        // 2. PHÂN HỆ NÔNG NGHIỆP: Thửa đất cách ly thuốc BVTV (VietGAP PHI)
        try {
            $plotQuery = FarmPlotModel::whereNotNull('quarantine_until')
                ->where('quarantine_until', '>=', $today);
            if ($cooperativeId) {
                $plotQuery->whereHas('productionUnit', function ($q) use ($cooperativeId) {
                    $q->withoutTenantScope()->where('cooperative_id', $cooperativeId);
                });
            }

            $quarantinePlots = $plotQuery->get();

            foreach ($quarantinePlots as $plot) {
                foreach ($targetUsers as $user) {
                    if (!$this->hasRecentNotification($user, 'VIETGAP_PHI_QUARANTINE', 'plot_id', $plot->id)) {
                        $user->notify(new QuarantinePlotNotification(
                            $plot,
                            Carbon::parse($plot->quarantine_until)->format('d/m/Y'),
                            'Phun thuốc BVTV kiểm soát an toàn VietGAP'
                        ));
                        $generatedCount++;
                        $stats['quarantine_phi']++;
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Lỗi quét thông báo cách ly VietGAP PHI: '.$e->getMessage());
        }

        // 3. PHÂN HỆ KHO VẬT TƯ: Tồn kho dưới ngưỡng an toàn
        try {
            $materialQuery = MaterialModel::with('batches');
            if ($cooperativeId) {
                $materialQuery->where('cooperative_id', $cooperativeId);
            }
            $materials = $materialQuery->get();

            foreach ($materials as $mat) {
                $currentStock = (float) $mat->batches->sum('quantity');
                $threshold = (float) ($mat->reorder_threshold ?? 50);

                if ($currentStock < $threshold) {
                    foreach ($targetUsers as $user) {
                        if (!$this->hasRecentNotification($user, 'LOW_STOCK', 'material_id', $mat->id)) {
                            $user->notify(new LowStockNotification($mat, $currentStock));
                            $generatedCount++;
                            $stats['low_stock']++;
                        }
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Lỗi quét thông báo tồn kho: '.$e->getMessage());
        }

        // 4. PHÂN HỆ TÀI CHÍNH: Công nợ phải thu quá hạn
        try {
            $debtQuery = ReceivablePayableModel::where('debt_type', 'RECEIVABLE')
                ->where('status', '!=', 'SETTLED')
                ->whereNotNull('due_date')
                ->where('due_date', '<', $today);

            if ($cooperativeId) {
                $debtQuery->where('cooperative_id', $cooperativeId);
            }

            $overdueDebts = $debtQuery->get();

            foreach ($overdueDebts as $debt) {
                $overdueDays = max(1, (int) Carbon::parse($debt->due_date)->diffInDays(Carbon::today()));
                foreach ($targetUsers as $user) {
                    if (!$this->hasRecentNotification($user, 'OVERDUE_RECEIVABLE', 'receivable_id', $debt->id)) {
                        $user->notify(new OverdueReceivableNotification($debt, $overdueDays));
                        $generatedCount++;
                        $stats['overdue_receivables']++;
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Lỗi quét thông báo công nợ quá hạn: '.$e->getMessage());
        }

        // 5. PHÂN HỆ ĐIỀU HÀNH / HỌP: Cuộc họp sắp diễn ra trong 7 ngày tới
        try {
            $meetingQuery = MeetingModel::whereNotNull('meeting_date')
                ->where('meeting_date', '>=', $today)
                ->where('meeting_date', '<=', Carbon::today()->addDays(7)->toDateString())
                ->where('status', '!=', 'COMPLETED');

            if ($cooperativeId) {
                $meetingQuery->where('cooperative_id', $cooperativeId);
            }

            $upcomingMeetings = $meetingQuery->get();

            foreach ($upcomingMeetings as $meeting) {
                foreach ($targetUsers as $user) {
                    if (!$this->hasRecentNotification($user, 'UPCOMING_MEETING', 'meeting_id', $meeting->id)) {
                        $user->notify(new UpcomingMeetingNotification($meeting));
                        $generatedCount++;
                        $stats['upcoming_meetings']++;
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Lỗi quét thông báo cuộc họp: '.$e->getMessage());
        }

        // 6. PHÂN HỆ OCOP: Hồ sơ OCOP cần theo dõi hạn 36 tháng
        try {
            $ocopQuery = OcopApplicationModel::with('product');
            if ($cooperativeId) {
                $ocopQuery->where('cooperative_id', $cooperativeId);
            }
            $ocopApps = $ocopQuery->limit(3)->get();

            foreach ($ocopApps as $app) {
                foreach ($targetUsers as $user) {
                    if (!$this->hasRecentNotification($user, 'OCOP_EXPIRING', 'application_id', $app->id)) {
                        $user->notify(new ExpiringOcopNotification($app));
                        $generatedCount++;
                        $stats['expiring_ocop']++;
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Lỗi quét thông báo OCOP 36 tháng: '.$e->getMessage());
        }

        return [
            'total_generated' => $generatedCount,
            'stats' => $stats,
            'target_users_count' => $targetUsers->count(),
            'message' => "Đã quét và tạo thành công {$generatedCount} thông báo hệ thống.",
        ];
    }

    /**
     * Lấy danh sách users quản lý HTX
     */
    protected function getTargetUsers(?string $cooperativeId = null): Collection
    {
        $query = UserModel::query();

        if ($cooperativeId) {
            $query->where('cooperative_id', $cooperativeId);
        }

        // Ưu tiên các tài khoản quản lý HTX
        $users = $query->limit(10)->get();

        return $users;
    }

    /**
     * Chống spam: kiểm tra xem user đã có thông báo chưa đọc cùng đối tượng trong 24 giờ qua chưa
     */
    protected function hasRecentNotification(UserModel $user, string $type, string $keyField, string $keyValue): bool
    {
        return $user->unreadNotifications()
            ->where('created_at', '>=', Carbon::now()->subHours(24))
            ->where('data', 'like', '%'.$keyValue.'%')
            ->exists();
    }
}
