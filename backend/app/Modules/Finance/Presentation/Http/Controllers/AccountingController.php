<?php

namespace Modules\Finance\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Application\Services\AccountingArchiveService;
use Modules\Finance\Application\Services\AccountingBookService;
use Modules\Finance\Application\Services\AccountingPeriodService;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;

class AccountingController extends BaseController
{
    public function __construct(
        private readonly AccountingPeriodService $periodService,
        private readonly AccountingArchiveService $archiveService,
        private readonly AccountingBookService $bookService,
        private readonly TenantContext $tenantContext
    ) {}

    public function listPeriods(): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem danh sách kỳ kế toán', status: 403);
        }

        $periods = $this->periodService->listPeriods();

        return ApiResponse::success(
            data: $periods->map(fn (AccountingPeriodModel $p) => $this->formatPeriod($p))->values(),
            message: 'Lấy danh sách kỳ kế toán thành công'
        );
    }

    public function storePeriod(Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền mở kỳ kế toán mới', status: 403);
        }

        $validated = $request->validate([
            'period_code' => ['required', 'string', 'max:30'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date'],
        ]);

        $period = $this->periodService->openPeriod(
            periodCode: $validated['period_code'],
            startDate: $validated['start_date'],
            endDate: $validated['end_date'],
            cooperativeId: $request->input('cooperative_id')
        );

        return ApiResponse::success(
            data: $this->formatPeriod($period),
            message: 'Mở kỳ kế toán thành công',
            status: 201
        );
    }

    public function preCloseCheck(string $id): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền kiểm tra tiền khóa sổ kỳ kế toán', status: 403);
        }

        $checklist = $this->periodService->evaluatePreCloseChecklist($id);

        return ApiResponse::success(
            data: $checklist,
            message: 'Đánh giá điều kiện tiền khóa sổ thành công'
        );
    }

    public function closePeriod(string $id): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền khóa sổ kỳ kế toán', status: 403);
        }

        $period = $this->periodService->closePeriod($id);

        return ApiResponse::success(
            data: $this->formatPeriod($period),
            message: "Đã khóa sổ và niêm phong số dư kỳ kế toán [{$period->period_code}]"
        );
    }

    public function reopenPeriod(string $id, Request $request): JsonResponse
    {
        $actor = auth()->user();
        $isHighAuthority = $actor && method_exists($actor, 'hasRole') && (
            $actor->hasRole('HTX_OWNER')
            || $actor->hasRole('SYSTEM_ADMIN')
        );

        if (!$isHighAuthority) {
            return ApiResponse::error(
                'FORBIDDEN',
                'Chỉ Chủ tịch HTX (HTX_OWNER) hoặc Quản trị hệ thống (SYSTEM_ADMIN) mới có quyền mở khóa khẩn cấp kỳ kế toán đã khóa sổ',
                status: 403
            );
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:10', 'max:500'],
        ]);

        $period = $this->periodService->reopenPeriod($id, $validated['reason']);

        return ApiResponse::success(
            data: $this->formatPeriod($period),
            message: "Đã mở khóa khẩn cấp kỳ kế toán [{$period->period_code}] và lưu vết kiểm toán"
        );
    }

    public function periodBalances(string $id): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem bảng cân đối số dư kỳ kế toán', status: 403);
        }

        $balances = $this->periodService->getPeriodBalances($id);

        return ApiResponse::success(
            data: $balances,
            message: 'Lấy bảng cân đối số dư kỳ kế toán thành công'
        );
    }

    public function yearEndClose(Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thực hiện bút toán kết chuyển cuối năm tài chính', status: 403);
        }

        $validated = $request->validate([
            'year' => ['required', 'integer', 'min:2020', 'max:2100'],
        ]);

        $result = $this->periodService->executeYearEndClosing((int) $validated['year']);

        return ApiResponse::success(
            data: $result,
            message: $result['already_closed']
                ? "Năm tài chính {$validated['year']} đã có bút toán kết chuyển [{$result['entry_number']}]"
                : "Đã lập bút toán kết chuyển cuối năm {$validated['year']} (TK 911 -> TK 421) thành công"
        );
    }

    public function archivePeriod(string $id): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền đóng gói lưu trữ sổ sách kế toán', status: 403);
        }

        $archive = $this->archiveService->archivePeriod($id);

        return ApiResponse::success(
            data: $archive,
            message: "Đã đóng gói lưu trữ sổ sách kỳ [{$archive['period_code']}] kèm niêm phong SHA-256"
        );
    }

    public function downloadArchive(string $id): Response|JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền tải gói lưu trữ sổ sách kế toán', status: 403);
        }

        $file = $this->archiveService->readArchiveForDownload($id);

        return response($file['content'], 200, [
            'Content-Type' => $file['mime_type'],
            'Content-Disposition' => 'attachment; filename="'.$file['filename'].'"',
            'X-Archive-SHA256' => $file['sha256'],
        ]);
    }

    public function listJournalEntries(Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem sổ nhật ký chung', status: 403);
        }

        $query = JournalEntryModel::with('lines');
        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }
        if ($request->filled('source_type')) {
            $query->where('source_type', $request->input('source_type'));
        }
        if ($request->filled('year') && !$request->filled('date_from') && !$request->filled('date_to')) {
            $year = (int) $request->input('year');
            $query->where('posting_date', '>=', sprintf('%04d-01-01', $year))
                ->where('posting_date', '<=', sprintf('%04d-12-31', $year));
        }
        if ($request->filled('date_from')) {
            $query->where('posting_date', '>=', $request->input('date_from'));
        }
        if ($request->filled('date_to')) {
            $query->where('posting_date', '<=', $request->input('date_to'));
        }
        if ($request->filled('account_code')) {
            $accountCode = trim((string) $request->input('account_code'));
            $query->whereHas('lines', fn ($q) => $q->where('account_code', 'like', $accountCode.'%'));
        }
        if ($request->filled('search')) {
            $search = '%'.trim((string) $request->input('search')).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('entry_number', $likeOp, $search)
                    ->orWhere('description', $likeOp, $search);
            });
        }

        $paginator = $query->orderBy('posting_date', 'desc')
            ->orderBy('created_at', 'desc')
            ->paginate(min(max((int) $request->input('per_page', 20), 1), 100));

        return ApiResponse::success(
            data: collect($paginator->items())->map(fn (JournalEntryModel $entry) => [
                'id' => $entry->id,
                'entry_number' => $entry->entry_number,
                'posting_date' => $entry->posting_date?->format('Y-m-d'),
                'source_type' => $entry->source_type,
                'source_id' => $entry->source_id,
                'description' => $entry->description,
                'status' => $entry->status,
                'lines' => $entry->lines->map(fn ($line) => [
                    'account_code' => $line->account_code,
                    'debit_amount' => (float) $line->debit_amount,
                    'credit_amount' => (float) $line->credit_amount,
                    'member_id' => $line->member_id,
                    'partner_scope' => $line->partner_scope,
                ])->values(),
            ])->values(),
            message: 'Lấy sổ nhật ký hạch toán kép TT 71/2024 thành công',
            meta: [
                'page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ]
        );
    }

    public function cashBookLedger(Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem Sổ quỹ tiền mặt / Sổ tiền gửi ngân hàng', status: 403);
        }

        $filters = $request->only([
            'fund_channel',
            'date_from',
            'date_to',
            'year',
            'quarter',
            'month',
            'accounting_period_id',
        ]);

        $book = $this->bookService->getCashBookLedger($filters, $request->input('cooperative_id'));

        return ApiResponse::success(
            data: $book,
            message: 'Lấy Sổ quỹ / Sổ tiền gửi ngân hàng chuẩn TT 71/2024 thành công'
        );
    }

    public function accountLedger(Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem Sổ chi tiết tài khoản', status: 403);
        }

        $filters = $request->only([
            'account_code',
            'member_id',
            'date_from',
            'date_to',
            'year',
            'quarter',
            'month',
            'accounting_period_id',
        ]);

        $ledger = $this->bookService->getAccountLedger($filters, $request->input('cooperative_id'));

        return ApiResponse::success(
            data: $ledger,
            message: 'Lấy Sổ chi tiết tài khoản chuẩn TT 71/2024 thành công'
        );
    }

    public function seasonFinancialSummary(Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem Báo cáo Tài chính Mùa vụ', status: 403);
        }

        $filters = $request->only(['crop_season_id']);
        $summary = $this->bookService->getSeasonFinancialSummary($filters, $request->input('cooperative_id'));

        return ApiResponse::success(
            data: $summary,
            message: 'Lấy Báo cáo Tài chính Mùa vụ thành công'
        );
    }

    private function formatPeriod(AccountingPeriodModel $p): array
    {
        return [
            'id' => $p->id,
            'cooperative_id' => $p->cooperative_id,
            'period_code' => $p->period_code,
            'start_date' => $p->start_date?->format('Y-m-d'),
            'end_date' => $p->end_date?->format('Y-m-d'),
            'status' => $p->status,
            'closed_by' => $p->closed_by,
            'closed_at' => $p->closed_at?->toIso8601String(),
            'snapshot_hash' => $p->snapshot_hash,
            'balances_count' => (int) ($p->balances_count ?? $p->balances()->count()),
            'closing_journal_entry_id' => $p->closing_journal_entry_id,
            'reopened_by' => $p->reopened_by,
            'reopened_at' => $p->reopened_at?->toIso8601String(),
            'reopen_reason' => $p->reopen_reason,
            'archive_disk' => $p->archive_disk,
            'archive_path' => $p->archive_path,
            'archive_hash' => $p->archive_hash,
            'archived_at' => $p->archived_at?->toIso8601String(),
        ];
    }
}
