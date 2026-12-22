<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\DTOs\CreateCashTransactionDTO;
use Modules\Finance\Domain\Entities\CashTransaction;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ChartOfAccountModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;

class CashTransactionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService
    ) {}

    public function resolveDateWindow(array $filters, ?string $coopId = null): array
    {
        if (!empty($filters['accounting_period_id'])) {
            $periodQuery = AccountingPeriodModel::query()->where('id', $filters['accounting_period_id']);
            if ($coopId) {
                $periodQuery->where('cooperative_id', $coopId);
            }
            $period = $periodQuery->first();
            if (!$period) {
                throw new DomainException('Kỳ kế toán không tồn tại hoặc không thuộc Hợp tác xã hiện tại', 'ACCOUNTING_PERIOD_NOT_FOUND', null, 404);
            }

            return [
                'date_from' => $period->start_date?->format('Y-m-d'),
                'date_to' => $period->end_date?->format('Y-m-d'),
                'period_code' => $period->period_code,
            ];
        }

        if (!empty($filters['date_from']) || !empty($filters['date_to'])) {
            return [
                'date_from' => !empty($filters['date_from']) ? (string) $filters['date_from'] : null,
                'date_to' => !empty($filters['date_to']) ? (string) $filters['date_to'] : null,
                'period_code' => null,
            ];
        }

        if (!empty($filters['year'])) {
            $year = (int) $filters['year'];
            if ($year >= 2000 && $year <= 2100) {
                if (!empty($filters['month'])) {
                    $month = max(1, min(12, (int) $filters['month']));
                    $start = Carbon::create($year, $month, 1);

                    return [
                        'date_from' => $start->toDateString(),
                        'date_to' => $start->copy()->endOfMonth()->toDateString(),
                        'period_code' => sprintf('%04d-M%02d', $year, $month),
                    ];
                }

                if (!empty($filters['quarter'])) {
                    $quarter = max(1, min(4, (int) $filters['quarter']));
                    $startMonth = (($quarter - 1) * 3) + 1;
                    $start = Carbon::create($year, $startMonth, 1);

                    return [
                        'date_from' => $start->toDateString(),
                        'date_to' => $start->copy()->addMonths(2)->endOfMonth()->toDateString(),
                        'period_code' => sprintf('%04d-Q%d', $year, $quarter),
                    ];
                }

                return [
                    'date_from' => sprintf('%04d-01-01', $year),
                    'date_to' => sprintf('%04d-12-31', $year),
                    'period_code' => (string) $year,
                ];
            }
        }

        return [
            'date_from' => null,
            'date_to' => null,
            'period_code' => null,
        ];
    }

    public function listTransactions(array $filters = [], int $perPage = 15, string $sort = '-transaction_date'): LengthAwarePaginator
    {
        $coopId = $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null;
        $window = $this->resolveDateWindow($filters, $coopId);

        $query = CashTransactionModel::with(['cooperative', 'member', 'creator', 'approver']);

        if ($coopId) {
            $query->where('cooperative_id', $coopId);
        }

        if (!empty($filters['transaction_type'])) {
            $query->where('transaction_type', $filters['transaction_type']);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['category'])) {
            $query->where('category', $filters['category']);
        }

        if (!empty($filters['fund_channel'])) {
            $query->where('fund_channel', $filters['fund_channel']);
        }

        if (!empty($window['date_from'])) {
            $query->where('transaction_date', '>=', $window['date_from']);
        }

        if (!empty($window['date_to'])) {
            $query->where('transaction_date', '<=', $window['date_to']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim((string) $filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('voucher_number', $likeOp, $search)
                    ->orWhere('payer_payee', $likeOp, $search)
                    ->orWhere('description', $likeOp, $search);
            });
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['transaction_date', 'created_at', 'voucher_number', 'amount', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection)->orderBy('created_at', $sortDirection);
        } else {
            $query->orderBy('transaction_date', 'desc')->orderBy('created_at', 'desc');
        }

        $paginator = $query->paginate(min(max($perPage, 1), 100));

        $this->enrichTransactionsWithRunningBalanceAndJournal(
            items: collect($paginator->items()),
            fundChannel: !empty($filters['fund_channel']) ? (string) $filters['fund_channel'] : null,
            coopId: $coopId
        );

        return $paginator;
    }

    public function getTransactionById(string $id, bool $enrich = true): CashTransactionModel
    {
        $query = CashTransactionModel::with(['cooperative', 'member', 'creator', 'approver']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $tx = $query->where('id', $id)->first();

        if (!$tx) {
            throw new DomainException('Giao dịch tiền mặt không tồn tại trong hệ thống', 'CASH_TRANSACTION_NOT_FOUND', null, 404);
        }

        if ($enrich) {
            $this->enrichTransactionsWithRunningBalanceAndJournal(
                items: collect([$tx]),
                fundChannel: $tx->fund_channel ?? 'CASH_111',
                coopId: $tx->cooperative_id
            );
        }

        return $tx;
    }

    /**
     * Gắn số dư lũy kế thực tế (tính toàn cục theo thứ tự ngày chứng từ, không bị đứt khi phân trang/lọc)
     * và định khoản Nợ/Có thực tế đã ghi sổ cái cho từng phiếu thu/chi.
     */
    private function enrichTransactionsWithRunningBalanceAndJournal(Collection $items, ?string $fundChannel, ?string $coopId): void
    {
        if ($items->isEmpty()) {
            return;
        }

        $resolvedCoopId = $coopId ?: $items->first()?->cooperative_id;
        if (!$resolvedCoopId) {
            return;
        }

        // 1. Tính số dư lũy kế theo đúng thứ tự thời gian (transaction_date, created_at, id)
        // Chỉ quét cửa sổ ngày của trang hiện tại + 1 truy vấn SQL SUM cho số dư đầu kỳ trước ngày nhỏ nhất của trang.
        $baseQuery = CashTransactionModel::withoutTenantScope()
            ->where('cooperative_id', $resolvedCoopId)
            ->whereIn('status', ['POSTED', 'REVERSED']);

        if ($fundChannel === 'CASH_111') {
            $baseQuery->where(function ($q) {
                $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
            });
        } elseif ($fundChannel === 'BANK_112') {
            $baseQuery->where('fund_channel', 'BANK_112');
        }

        $dates = $items
            ->map(fn ($item) => $item->transaction_date?->format('Y-m-d'))
            ->filter()
            ->sort()
            ->values();

        $running = 0.0;
        $windowQuery = clone $baseQuery;

        if ($dates->isNotEmpty()) {
            $minDate = $dates->first();
            $maxDate = $dates->last();

            $opening = (float) ((clone $baseQuery)
                ->whereDate('transaction_date', '<', $minDate)
                ->selectRaw("COALESCE(SUM(CASE WHEN UPPER(transaction_type) IN ('INCOME', 'RECEIPT') THEN amount ELSE -amount END), 0) as net")
                ->value('net') ?? 0.0);

            $running = round($opening, 2);
            $windowQuery
                ->whereDate('transaction_date', '>=', $minDate)
                ->whereDate('transaction_date', '<=', $maxDate);
        }

        $runningById = [];
        $pageIdSet = array_flip($items->pluck('id')->all());

        $windowRows = $windowQuery
            ->orderBy('transaction_date', 'asc')
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc')
            ->get(['id', 'transaction_type', 'amount']);

        foreach ($windowRows as $row) {
            $isIncome = in_array(strtoupper((string) $row->transaction_type), ['INCOME', 'RECEIPT'], true);
            $running = round($running + ($isIncome ? (float) $row->amount : -(float) $row->amount), 2);
            if (isset($pageIdSet[$row->id])) {
                $runningById[$row->id] = $running;
            }
        }

        // 2. Nạp bút toán Sổ cái thực tế theo source_id hoặc số bút toán JE-{voucher_number}
        $pageIds = $items->pluck('id')->all();
        $expectedEntryNumbers = $items->pluck('voucher_number')
            ->filter()
            ->map(fn ($v) => 'JE-'.$v)
            ->all();

        $entries = JournalEntryModel::withoutTenantScope()
            ->with('lines')
            ->where('cooperative_id', $resolvedCoopId)
            ->where(function ($q) use ($pageIds, $expectedEntryNumbers) {
                $q->whereIn('source_id', $pageIds);
                if (!empty($expectedEntryNumbers)) {
                    $q->orWhereIn('entry_number', $expectedEntryNumbers);
                }
            })
            ->get();

        $entryBySourceId = [];
        $entryByNumber = [];
        foreach ($entries as $entry) {
            if (!empty($entry->source_id) && !isset($entryBySourceId[$entry->source_id])) {
                $entryBySourceId[$entry->source_id] = $entry;
            }
            if (!empty($entry->entry_number) && !isset($entryByNumber[$entry->entry_number])) {
                $entryByNumber[$entry->entry_number] = $entry;
            }
        }

        $accountNames = ChartOfAccountModel::query()
            ->where(function ($q) use ($resolvedCoopId) {
                $q->whereNull('cooperative_id')->orWhere('cooperative_id', $resolvedCoopId);
            })
            ->pluck('account_name', 'account_code')
            ->all();

        foreach ($items as $tx) {
            $tx->setAttribute('running_balance', $runningById[$tx->id] ?? null);

            $matchedEntry = $entryBySourceId[$tx->id]
                ?? $entryByNumber['JE-'.$tx->voucher_number]
                ?? null;

            if ($matchedEntry) {
                $tx->setAttribute('journal_entry_summary', [
                    'id' => $matchedEntry->id,
                    'entry_number' => $matchedEntry->entry_number,
                    'posting_date' => $matchedEntry->posting_date?->format('Y-m-d'),
                    'source_type' => $matchedEntry->source_type,
                    'status' => $matchedEntry->status,
                    'lines' => $matchedEntry->lines->map(function ($line) use ($accountNames) {
                        $ctrl = substr(trim((string) $line->account_code), 0, 3);

                        return [
                            'account_code' => $line->account_code,
                            'account_name' => $accountNames[$line->account_code] ?? $accountNames[$ctrl] ?? ('Tài khoản '.$line->account_code),
                            'debit_amount' => (float) $line->debit_amount,
                            'credit_amount' => (float) $line->credit_amount,
                            'partner_scope' => $line->partner_scope,
                        ];
                    })->values()->all(),
                ]);
            } else {
                $tx->setAttribute('journal_entry_summary', null);
            }
        }
    }

    public function calculateCashBalance(?string $coopId = null): float
    {
        $breakdown = $this->calculateCashBalanceBreakdown($coopId);

        return $breakdown['total'];
    }

    public function createTransaction(CreateCashTransactionDTO $dto): CashTransactionModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi tạo phiếu thu/chi', 'TENANT_REQUIRED', null, 400);
        }

        if (!empty($dto->memberId)) {
            $member = MemberModel::withoutTenantScope()->find($dto->memberId);
            if (!$member) {
                throw new DomainException('Xã viên liên kết giao dịch không tồn tại trong hệ thống', 'MEMBER_NOT_FOUND', null, 404);
            }
            if ($member->cooperative_id !== $coopId) {
                throw new DomainException('Xã viên liên kết giao dịch không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
        }

        $this->accountingPeriodService->assertPostingDateOpen($coopId, $dto->transactionDate);

        $prefix = $dto->transactionType === 'INCOME' ? 'PT' : 'PC';
        $voucherNumber = $dto->customVoucherNumber ?: strtoupper("{$prefix}-".now()->format('Ymd').'-'.Str::random(4));

        $exists = CashTransactionModel::where('cooperative_id', $coopId)
            ->where('voucher_number', $voucherNumber)
            ->exists();
        if ($exists) {
            throw new DomainException("Số chứng từ [{$voucherNumber}] đã tồn tại trong hệ thống", 'DUPLICATE_VOUCHER_NUMBER', null, 409);
        }

        $fundChannel = $dto->fundChannel
            ?: (strtoupper((string) $dto->paymentMethod) === 'BANK_TRANSFER' ? 'BANK_112' : 'CASH_111');
        $resolvedPaymentMethod = $dto->paymentMethod
            ? strtoupper($dto->paymentMethod)
            : ($fundChannel === 'BANK_112' ? 'BANK_TRANSFER' : 'CASH');

        $mergedEvidenceRef = $dto->evidenceReference ?? [];
        if (empty($mergedEvidenceRef['payment_method'])) {
            $mergedEvidenceRef['payment_method'] = $resolvedPaymentMethod;
        }

        $counterpartyScope = $dto->counterpartyScope
            ?: (!empty($dto->memberId) ? 'INTERNAL_MEMBER' : 'EXTERNAL_NON_MEMBER');

        $domainEntity = new CashTransaction(
            id: (string) Str::uuid(),
            cooperativeId: $coopId,
            voucherNumber: $voucherNumber,
            transactionType: $dto->transactionType,
            amount: $dto->amount,
            transactionDate: $dto->transactionDate,
            category: $dto->category,
            status: 'DRAFT',
            description: $dto->description,
            payerPayee: $dto->payerPayee,
            memberId: $dto->memberId,
            evidenceReference: $mergedEvidenceRef,
            createdBy: auth()->check() ? auth()->id() : null
        );

        $tx = CashTransactionModel::create([
            'id' => $domainEntity->id,
            'cooperative_id' => $domainEntity->cooperativeId,
            'voucher_number' => $domainEntity->voucherNumber,
            'transaction_type' => $domainEntity->transactionType,
            'fund_channel' => $fundChannel,
            'counterparty_scope' => $counterpartyScope,
            'amount' => $domainEntity->amount,
            'transaction_date' => $domainEntity->transactionDate,
            'category' => $domainEntity->category,
            'description' => $domainEntity->description,
            'payer_payee' => $domainEntity->payerPayee,
            'member_id' => $domainEntity->memberId,
            'status' => $domainEntity->status,
            'evidence_reference' => $domainEntity->evidenceReference,
            'created_by' => $domainEntity->createdBy,
        ]);

        $this->auditService->log(
            action: 'CASH_TRANSACTION_CREATED',
            entityType: 'CashTransaction',
            entityId: $tx->id,
            after: $tx->toArray(),
            cooperativeId: $coopId
        );

        return $tx->load(['member', 'creator']);
    }

    public function approveTransaction(string $id): CashTransactionModel
    {
        $tx = $this->getTransactionById($id, enrich: false);

        if ($tx->status === 'APPROVED' || $tx->status === 'POSTED') {
            return $tx;
        }

        $approverId = auth()->check() ? auth()->id() : null;

        return DB::transaction(function () use ($tx, $approverId) {
            $lockedTx = CashTransactionModel::withoutTenantScope()
                ->where('id', $tx->id)
                ->where('cooperative_id', $tx->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedTx) {
                throw new DomainException('Không tìm thấy giao dịch tiền mặt', 'CASH_TRANSACTION_NOT_FOUND', null, 404);
            }

            if ($lockedTx->status === 'APPROVED' || $lockedTx->status === 'POSTED') {
                return $lockedTx->fresh(['member', 'creator', 'approver']);
            }

            if ($approverId && $lockedTx->created_by && $approverId === $lockedTx->created_by) {
                throw new DomainException(
                    'Vi phạm nguyên tắc Bất kiêm nhiệm (SoD): Người lập phiếu thu/chi không được tự phê duyệt phiếu của chính mình!',
                    'SEPARATION_OF_DUTIES_VIOLATION',
                    null,
                    403
                );
            }

            $this->accountingPeriodService->assertPostingDateOpen(
                $lockedTx->cooperative_id,
                $lockedTx->transaction_date?->format('Y-m-d') ?? now()->toDateString()
            );

            $domainEntity = new CashTransaction(
                id: $lockedTx->id,
                cooperativeId: $lockedTx->cooperative_id,
                voucherNumber: $lockedTx->voucher_number,
                transactionType: $lockedTx->transaction_type,
                amount: (float) $lockedTx->amount,
                transactionDate: $lockedTx->transaction_date->format('Y-m-d'),
                category: $lockedTx->category,
                status: $lockedTx->status,
                createdBy: $lockedTx->created_by,
                approvedBy: $lockedTx->approved_by
            );

            $domainEntity->approve($approverId ?: 'SYSTEM');

            $lockedTx->update([
                'status' => $domainEntity->status,
                'approved_by' => $approverId,
            ]);

            $this->auditService->log(
                action: 'CASH_TRANSACTION_APPROVED',
                entityType: 'CashTransaction',
                entityId: $lockedTx->id,
                after: $lockedTx->toArray(),
                cooperativeId: $lockedTx->cooperative_id
            );

            return $lockedTx->fresh(['member', 'creator', 'approver']);
        });
    }

    public function postTransaction(string $id): CashTransactionModel
    {
        $tx = $this->getTransactionById($id, enrich: false);

        if ($tx->status === 'POSTED') {
            return $tx; // Idempotent
        }

        return DB::transaction(function () use ($tx) {
            DB::table('cooperatives')->where('id', $tx->cooperative_id)->lockForUpdate()->first();
            $lockedTx = CashTransactionModel::where('id', $tx->id)
                ->where('cooperative_id', $tx->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedTx) {
                throw new DomainException('Phiếu thu/chi không tồn tại', 'CASH_TRANSACTION_NOT_FOUND', null, 404);
            }
            if ($lockedTx->status === 'POSTED') {
                return $lockedTx->fresh(['member', 'creator', 'approver']);
            }

            $domainEntity = new CashTransaction(
                id: $lockedTx->id,
                cooperativeId: $lockedTx->cooperative_id,
                voucherNumber: $lockedTx->voucher_number,
                transactionType: $lockedTx->transaction_type,
                amount: (float) $lockedTx->amount,
                transactionDate: $lockedTx->transaction_date->format('Y-m-d'),
                category: $lockedTx->category,
                status: $lockedTx->status
            );

            $domainEntity->post();

            $this->accountingPeriodService->assertPostingDateOpen(
                $lockedTx->cooperative_id,
                $lockedTx->transaction_date?->format('Y-m-d') ?? now()->toDateString()
            );

            // Negative cash balance prevention per channel (CASH_111 vs BANK_112)
            if (in_array($lockedTx->transaction_type, ['EXPENSE', 'PAYMENT'], true)) {
                $channel = $lockedTx->fund_channel ?: 'CASH_111';
                $breakdown = $this->calculateCashBalanceBreakdown($lockedTx->cooperative_id);
                $currentChannelBalance = $channel === 'BANK_112' ? $breakdown['bank_112'] : $breakdown['cash_111'];
                if ($currentChannelBalance < (float) $lockedTx->amount) {
                    $channelLabel = $channel === 'BANK_112' ? 'tài khoản ngân hàng (TK 112)' : 'quỹ tiền mặt (TK 111)';
                    throw new DomainException(
                        "Số dư {$channelLabel} hiện tại (".number_format($currentChannelBalance, 0, ',', '.').' đ) không đủ để chi ('.number_format((float) $lockedTx->amount, 0, ',', '.').' đ). Quỹ không được phép âm theo Luật Kế toán & Thông tư 71/2024/TT-BTC!',
                        'INSUFFICIENT_CASH_BALANCE',
                        null,
                        422
                    );
                }
            }

            $lockedTx->update(['status' => $domainEntity->status]);
            $this->journalPostingService->postCashTransaction($lockedTx);

            $this->auditService->log(
                action: 'CASH_TRANSACTION_POSTED',
                entityType: 'CashTransaction',
                entityId: $lockedTx->id,
                after: $lockedTx->toArray(),
                cooperativeId: $lockedTx->cooperative_id
            );

            return $lockedTx->fresh(['member', 'creator', 'approver']);
        });
    }

    public function calculateCashBalanceBreakdown(?string $cooperativeId = null): array
    {
        $coopId = $cooperativeId ?: ($this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null);

        // Exclude REVERSED originals and their REV counter-entries consistently
        $base = CashTransactionModel::query()
            ->where('status', 'POSTED')
            ->whereNull('reversal_of_id');
        if ($coopId) {
            $base->where('cooperative_id', $coopId);
        }

        $cashIncome = (float) (clone $base)->where(function ($q) {
            $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
        })->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $cashExpense = (float) (clone $base)->where(function ($q) {
            $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
        })->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
        $bankIncome = (float) (clone $base)->where('fund_channel', 'BANK_112')->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $bankExpense = (float) (clone $base)->where('fund_channel', 'BANK_112')->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');

        $cash111 = round($cashIncome - $cashExpense, 2);
        $bank112 = round($bankIncome - $bankExpense, 2);

        return [
            'cash_111' => $cash111,
            'bank_112' => $bank112,
            'total' => round($cash111 + $bank112, 2),
        ];
    }

    public function calculatePeriodSummary(array $filters = [], ?string $cooperativeId = null): array
    {
        $coopId = $cooperativeId ?: ($this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null);
        $window = $this->resolveDateWindow($filters, $coopId);
        $dateFrom = $window['date_from'];
        $dateTo = $window['date_to'];

        $sumPostedNet = function ($baseQuery): float {
            $inc = (float) (clone $baseQuery)->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
            $exp = (float) (clone $baseQuery)->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');

            return round($inc - $exp, 2);
        };

        $makeBase = function () use ($coopId, $filters) {
            $q = CashTransactionModel::query()
                ->where('status', 'POSTED')
                ->whereNull('reversal_of_id');
            if ($coopId) {
                $q->where('cooperative_id', $coopId);
            }
            if (!empty($filters['fund_channel'])) {
                if ($filters['fund_channel'] === 'CASH_111') {
                    $q->where(function ($sub) {
                        $sub->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
                    });
                } else {
                    $q->where('fund_channel', $filters['fund_channel']);
                }
            }

            return $q;
        };

        $openingBalance = 0.0;
        if (!empty($dateFrom)) {
            $openingBalance = $sumPostedNet((clone $makeBase())->where('transaction_date', '<', $dateFrom));
        }

        $periodQuery = $makeBase();
        if (!empty($dateFrom)) {
            $periodQuery->where('transaction_date', '>=', $dateFrom);
        }
        if (!empty($dateTo)) {
            $periodQuery->where('transaction_date', '<=', $dateTo);
        }

        $periodIncome = round((float) (clone $periodQuery)->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount'), 2);
        $periodExpense = round((float) (clone $periodQuery)->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount'), 2);
        $closingBalance = round($openingBalance + $periodIncome - $periodExpense, 2);

        $upToQuery = CashTransactionModel::query()
            ->where('status', 'POSTED')
            ->whereNull('reversal_of_id');
        if ($coopId) {
            $upToQuery->where('cooperative_id', $coopId);
        }
        if (!empty($dateTo)) {
            $upToQuery->where('transaction_date', '<=', $dateTo);
        }

        $cash111Closing = $sumPostedNet((clone $upToQuery)->where(function ($q) {
            $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
        }));
        $bank112Closing = $sumPostedNet((clone $upToQuery)->where('fund_channel', 'BANK_112'));

        return [
            'date_from' => $dateFrom,
            'date_to' => $dateTo,
            'period_code' => $window['period_code'],
            'opening_balance' => $openingBalance,
            'period_income' => $periodIncome,
            'period_expense' => $periodExpense,
            'net_change' => round($periodIncome - $periodExpense, 2),
            'closing_balance' => $closingBalance,
            'cash_111_closing' => $cash111Closing,
            'bank_112_closing' => $bank112Closing,
        ];
    }

    public function reverseTransaction(string $id, string $reason): CashTransactionModel
    {
        $tx = $this->getTransactionById($id, enrich: false);
        if ($tx->status !== 'POSTED') {
            throw new DomainException('Chỉ phiếu thu/chi đã ghi sổ (POSTED) mới có thể lập bút toán đảo', 'INVALID_TRANSACTION_STATE', null, 422);
        }

        if ($tx->reversal_of_id !== null) {
            throw new DomainException('Không được phép đảo một bút toán đã là chứng từ đảo', 'CANNOT_REVERSE_REVERSAL', null, 422);
        }

        return DB::transaction(function () use ($tx, $reason) {
            DB::table('cooperatives')->where('id', $tx->cooperative_id)->lockForUpdate()->first();
            $lockedTx = CashTransactionModel::where('id', $tx->id)->lockForUpdate()->first();
            if ($lockedTx->status !== 'POSTED') {
                throw new DomainException('Phiếu thu/chi đã được đảo hoặc không ở trạng thái POSTED', 'INVALID_TRANSACTION_STATE', null, 422);
            }

            if ($lockedTx->reversal_of_id !== null || CashTransactionModel::where('reversal_of_id', $lockedTx->id)->exists()) {
                throw new DomainException('Chứng từ này không thể đảo thêm lần nữa', 'CANNOT_REVERSE_REVERSAL', null, 422);
            }

            $evRef = is_array($lockedTx->evidence_reference) ? $lockedTx->evidence_reference : [];
            $lockedCategories = [
                'QUYET_TOAN_MUA_VU',
                'CAPITAL_CONTRIBUTION',
                'GOP_VON',
                'THU_GOP_VON',
                'PROFIT_DISTRIBUTION',
                'CHIA_THANG_DU',
            ];
            if (
                in_array(strtoupper((string) $lockedTx->category), $lockedCategories, true)
                || !empty($evRef['stock_receipt_id'])
                || !empty($evRef['stock_issue_id'])
                || !empty($evRef['settlement_batch_id'])
            ) {
                throw new DomainException(
                    'Không thể đảo trực tiếp chứng từ thu/chi tự động liên kết nghiệp vụ gốc (Kho/Vốn/Quyết toán/Thặng dư). Vui lòng xử lý tại chứng từ gốc!',
                    'CANNOT_REVERSE_SYSTEM_VOUCHER',
                    null,
                    422
                );
            }

            // Both the original transaction period and current reversal posting period must be open
            if ($lockedTx->transaction_date) {
                $this->accountingPeriodService->assertPostingDateOpen(
                    $lockedTx->cooperative_id,
                    $lockedTx->transaction_date->format('Y-m-d')
                );
            }

            $postingDate = now()->toDateString();
            $this->accountingPeriodService->assertPostingDateOpen($lockedTx->cooperative_id, $postingDate);

            $reverseType = in_array($lockedTx->transaction_type, ['INCOME', 'RECEIPT'], true) ? 'EXPENSE' : 'INCOME';
            $channel = $lockedTx->fund_channel ?? 'CASH_111';

            if ($reverseType === 'EXPENSE') {
                $breakdown = $this->calculateCashBalanceBreakdown($lockedTx->cooperative_id);
                $currentChannelBalance = $channel === 'BANK_112' ? $breakdown['bank_112'] : $breakdown['cash_111'];
                if ($currentChannelBalance < (float) $lockedTx->amount) {
                    throw new DomainException(
                        'Không thể đảo phiếu thu đã chi dùng dẫn đến âm quỹ tiền mặt/ngân hàng!',
                        'INSUFFICIENT_CASH_BALANCE',
                        null,
                        422
                    );
                }
            }

            $revVoucher = 'REV-'.$lockedTx->voucher_number.'-'.Str::upper(Str::random(3));

            $reversal = CashTransactionModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $lockedTx->cooperative_id,
                'reversal_of_id' => $lockedTx->id,
                'voucher_number' => $revVoucher,
                'transaction_type' => $reverseType,
                'fund_channel' => $channel,
                'counterparty_scope' => $lockedTx->counterparty_scope ?? 'INTERNAL_MEMBER',
                'amount' => $lockedTx->amount,
                'transaction_date' => $postingDate,
                'category' => $lockedTx->category,
                'description' => 'Bút toán đảo chứng từ '.$lockedTx->voucher_number.': '.$reason,
                'payer_payee' => $lockedTx->payer_payee,
                'member_id' => $lockedTx->member_id,
                'status' => 'POSTED',
                'evidence_reference' => $lockedTx->evidence_reference,
                'created_by' => auth()->id(),
                'approved_by' => auth()->id(),
            ]);

            $lockedTx->update(['status' => 'REVERSED']);
            $this->journalPostingService->reverseCashTransaction($lockedTx, $reversal);

            $this->auditService->log(
                action: 'CASH_TRANSACTION_REVERSED',
                entityType: 'CashTransaction',
                entityId: $lockedTx->id,
                before: ['status' => 'POSTED'],
                after: ['status' => 'REVERSED', 'reversal_id' => $reversal->id, 'reason' => $reason],
                cooperativeId: $lockedTx->cooperative_id
            );

            return $reversal->fresh(['member', 'creator', 'approver']);
        });
    }
}
