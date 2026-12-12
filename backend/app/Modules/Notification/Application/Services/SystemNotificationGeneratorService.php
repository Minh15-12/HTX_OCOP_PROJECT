<?php

namespace Modules\Notification\Application\Services;

use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MeetingModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;
use Modules\Notification\Domain\Notifications\ExpiringOcopNotification;
use Modules\Notification\Domain\Notifications\FieldLogPendingNotification;
use Modules\Notification\Domain\Notifications\LowStockNotification;
use Modules\Notification\Domain\Notifications\OverdueReceivableNotification;
use Modules\Notification\Domain\Notifications\QuarantinePlotNotification;
use Modules\Notification\Domain\Notifications\StockPendingNotification;
use Modules\Notification\Domain\Notifications\UpcomingMeetingNotification;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

class SystemNotificationGeneratorService
{
    /**
     * Chỉ cán bộ quản lý/vận hành HTX mới được nhận thông báo vận hành, tài chính & kho.
     * Tuyệt đối không gửi cảnh báo nội bộ cho xã viên (HTX_MEMBER), hội đồng đánh giá ngoài hoặc tài khoản bị khóa.
     */
    public const MANAGEMENT_ROLE_CODES = [
        'HTX_OWNER',
        'HTX_DIRECTOR',
        'HTX_SUPERVISOR',
        'ACCOUNTANT',
        'STOREKEEPER',
        'AGRICULTURE_OFFICER',
        'OCOP_PREPARER',
    ];

    /**
     * Quét và sinh thông báo tự động từ dữ liệu thực tế trên các phân hệ, cô lập tuyệt đối theo từng HTX.
     */
    public function generateNotifications(?string $cooperativeId = null): array
    {
        if ($cooperativeId !== null) {
            return $this->generateForCooperative($cooperativeId);
        }

        $totalGenerated = 0;
        $totalTargetUsers = 0;
        $stats = [
            'quarantine_phi' => 0,
            'low_stock' => 0,
            'overdue_receivables' => 0,
            'upcoming_meetings' => 0,
            'expiring_ocop' => 0,
            'pending_stock_documents' => 0,
        ];

        $coopIds = CooperativeModel::where('status', 'ACTIVE')->pluck('id');
        foreach ($coopIds as $coopId) {
            $result = $this->generateForCooperative((string) $coopId);
            $totalGenerated += (int) ($result['total_generated'] ?? 0);
            $totalTargetUsers += (int) ($result['target_users_count'] ?? 0);
            foreach ($stats as $key => $val) {
                $stats[$key] += (int) ($result['stats'][$key] ?? 0);
            }
        }

        return [
            'total_generated' => $totalGenerated,
            'stats' => $stats,
            'target_users_count' => $totalTargetUsers,
            'message' => "Đã quét và tạo thành công {$totalGenerated} thông báo hệ thống.",
        ];
    }

    protected function generateForCooperative(string $cooperativeId): array
    {
        $generatedCount = 0;
        $stats = [
            'quarantine_phi' => 0,
            'low_stock' => 0,
            'overdue_receivables' => 0,
            'upcoming_meetings' => 0,
            'expiring_ocop' => 0,
            'pending_stock_documents' => 0,
        ];

        // 1. Xác định danh sách cán bộ quản lý đang ACTIVE thuộc đúng HTX
        $targetUsers = $this->getTargetUsers($cooperativeId);
        if ($targetUsers->isEmpty()) {
            return [
                'total_generated' => 0,
                'stats' => $stats,
                'target_users_count' => 0,
                'message' => 'Không tìm thấy người dùng đủ điều kiện nhận thông báo.',
            ];
        }

        $today = Carbon::today()->toDateString();

        // 2. PHÂN HỆ NÔNG NGHIỆP: Thửa đất cách ly thuốc BVTV (VietGAP PHI)
        try {
            $quarantinePlots = FarmPlotModel::whereNotNull('quarantine_until')
                ->where('quarantine_until', '>=', $today)
                ->whereHas('productionUnit', function ($q) use ($cooperativeId) {
                    $q->withoutTenantScope()->where('cooperative_id', $cooperativeId);
                })
                ->get();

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
            $materials = MaterialModel::withoutTenantScope()
                ->with(['batches' => fn ($q) => $q->withoutTenantScope()->where('cooperative_id', $cooperativeId)])
                ->where('cooperative_id', $cooperativeId)
                ->get();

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
            $overdueDebts = ReceivablePayableModel::withoutTenantScope()
                ->where('cooperative_id', $cooperativeId)
                ->where('debt_type', 'RECEIVABLE')
                ->where('status', '!=', 'SETTLED')
                ->whereNotNull('due_date')
                ->where('due_date', '<', $today)
                ->get();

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
            $upcomingMeetings = MeetingModel::withoutTenantScope()
                ->where('cooperative_id', $cooperativeId)
                ->whereNotNull('meeting_date')
                ->where('meeting_date', '>=', $today)
                ->where('meeting_date', '<=', Carbon::today()->addDays(7)->toDateString())
                ->where('status', '!=', 'COMPLETED')
                ->get();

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
            $ocopApps = OcopApplicationModel::withoutTenantScope()
                ->with(['product' => fn ($q) => $q->withoutTenantScope()])
                ->where('cooperative_id', $cooperativeId)
                ->limit(3)
                ->get();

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

        // 7. PHÂN HỆ KHO VẬT TƯ: Phiếu xuất kho (bao gồm phiếu từ BOM) & Phiếu nhập kho đang chờ phê duyệt
        try {
            $pendingIssues = StockIssueModel::withoutTenantScope()
                ->with([
                    'cropSeason',
                    'member' => fn ($q) => $q->withoutTenantScope(),
                ])
                ->where('cooperative_id', $cooperativeId)
                ->where('status', 'SUBMITTED')
                ->limit(15)
                ->get();

            $pendingReceipts = StockReceiptModel::withoutTenantScope()
                ->where('cooperative_id', $cooperativeId)
                ->where('status', 'SUBMITTED')
                ->limit(15)
                ->get();

            foreach ($pendingIssues as $issue) {
                $notif = new StockPendingNotification(
                    documentType: 'STOCK_ISSUE',
                    documentId: $issue->id,
                    documentNumber: $issue->issue_number,
                    totalAmount: (float) $issue->total_amount,
                    cropSeasonId: $issue->crop_season_id,
                    cropSeasonName: $issue->cropSeason?->name,
                    isCredit: (bool) $issue->is_credit,
                    memberName: $issue->member?->identity_information['full_name'] ?? $issue->member?->member_code
                );
                foreach ($targetUsers as $user) {
                    if (!$this->hasRecentNotification($user, 'STOCK_ISSUE_PENDING', 'issue_id', $issue->id)) {
                        $user->notify(clone $notif);
                        $generatedCount++;
                        $stats['pending_stock_documents']++;
                    }
                }
            }

            foreach ($pendingReceipts as $receipt) {
                $notif = new StockPendingNotification(
                    documentType: 'STOCK_RECEIPT',
                    documentId: $receipt->id,
                    documentNumber: $receipt->receipt_number,
                    totalAmount: (float) $receipt->total_amount
                );
                foreach ($targetUsers as $user) {
                    if (!$this->hasRecentNotification($user, 'STOCK_RECEIPT_PENDING', 'receipt_id', $receipt->id)) {
                        $user->notify(clone $notif);
                        $generatedCount++;
                        $stats['pending_stock_documents']++;
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Lỗi quét thông báo phiếu kho chờ duyệt: '.$e->getMessage());
        }

        // 8. PHÂN HỆ NÔNG NGHIỆP: Tác vụ ngoài đồng mới (SUBMITTED) đang chờ hậu kiểm ICS
        try {
            $pendingLogs = FarmingLogModel::with(['plot', 'performer', 'items'])
                ->where('status', 'SUBMITTED')
                ->whereHas('cropSeason.productionUnit', function ($q) use ($cooperativeId) {
                    $q->withoutTenantScope()->where('cooperative_id', $cooperativeId);
                })
                ->orderByDesc('created_at')
                ->limit(15)
                ->get();

            foreach ($pendingLogs as $pendingLog) {
                $notif = new FieldLogPendingNotification(
                    log: $pendingLog,
                    plotCode: $pendingLog->plot?->plot_code,
                    performerName: $pendingLog->performer?->full_name,
                    tankMixCount: $pendingLog->items ? $pendingLog->items->count() : 0
                );
                foreach ($targetUsers as $user) {
                    if (!$this->hasRecentNotification($user, 'FIELD_LOG_PENDING', 'log_id', $pendingLog->id)) {
                        $user->notify(clone $notif);
                        $generatedCount++;
                    }
                }
            }
        } catch (\Throwable $e) {
            Log::warning('Lỗi quét thông báo nhật ký ngoài đồng chờ hậu kiểm: '.$e->getMessage());
        }

        return [
            'total_generated' => $generatedCount,
            'stats' => $stats,
            'target_users_count' => $targetUsers->count(),
            'message' => "Đã quét và tạo thành công {$generatedCount} thông báo hệ thống.",
        ];
    }

    /**
     * Lấy danh sách users quản lý HTX đang hoạt động trong đúng phạm vi cooperativeId.
     */
    protected function getTargetUsers(string $cooperativeId): Collection
    {
        return UserModel::query()
            ->where('cooperative_id', $cooperativeId)
            ->where('status', 'ACTIVE')
            ->whereHas('roles', function ($q) {
                $q->whereIn('code', self::MANAGEMENT_ROLE_CODES)
                    ->orWhereIn('name', self::MANAGEMENT_ROLE_CODES);
            })
            ->limit(50)
            ->get();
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
