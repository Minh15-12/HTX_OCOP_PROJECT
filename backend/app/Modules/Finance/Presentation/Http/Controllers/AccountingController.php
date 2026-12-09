<?php

namespace Modules\Finance\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Application\Services\AccountingPeriodService;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;

class AccountingController extends BaseController
{
    public function __construct(
        private readonly AccountingPeriodService $periodService,
        private readonly TenantContext $tenantContext
    ) {}

    public function listPeriods(): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem danh sách kỳ kế toán', status: 403);
        }

        $periods = $this->periodService->listPeriods();

        return ApiResponse::success(
            data: $periods->map(fn ($p) => [
                'id' => $p->id,
                'cooperative_id' => $p->cooperative_id,
                'period_code' => $p->period_code,
                'start_date' => $p->start_date?->format('Y-m-d'),
                'end_date' => $p->end_date?->format('Y-m-d'),
                'status' => $p->status,
                'closed_by' => $p->closed_by,
                'closed_at' => $p->closed_at?->toIso8601String(),
            ])->values(),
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
            data: [
                'id' => $period->id,
                'cooperative_id' => $period->cooperative_id,
                'period_code' => $period->period_code,
                'start_date' => $period->start_date?->format('Y-m-d'),
                'end_date' => $period->end_date?->format('Y-m-d'),
                'status' => $period->status,
            ],
            message: 'Mở kỳ kế toán thành công',
            status: 201
        );
    }

    public function closePeriod(string $id): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền khóa sổ kỳ kế toán', status: 403);
        }

        $period = $this->periodService->closePeriod($id);

        return ApiResponse::success(
            data: [
                'id' => $period->id,
                'cooperative_id' => $period->cooperative_id,
                'period_code' => $period->period_code,
                'start_date' => $period->start_date?->format('Y-m-d'),
                'end_date' => $period->end_date?->format('Y-m-d'),
                'status' => $period->status,
                'closed_by' => $period->closed_by,
                'closed_at' => $period->closed_at?->toIso8601String(),
            ],
            message: "Đã khóa sổ kỳ kế toán [{$period->period_code}]"
        );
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
}
