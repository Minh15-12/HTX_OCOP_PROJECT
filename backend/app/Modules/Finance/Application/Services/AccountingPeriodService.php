<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Database\Seeders\ChartOfAccountSeeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodBalanceModel;
use Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ChartOfAccountModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;

class AccountingPeriodService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService
    ) {}

    public function listPeriods(?string $cooperativeId = null): Collection
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;

        return AccountingPeriodModel::query()
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
            ->withCount('balances')
            ->orderBy('start_date', 'desc')
            ->get();
    }

    public function findPeriodOrFail(string $periodId): AccountingPeriodModel
    {
        $query = AccountingPeriodModel::query();
        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $period = $query->where('id', $periodId)->first();
        if (!$period) {
            throw new DomainException('Kỳ kế toán không tồn tại hoặc không thuộc Hợp tác xã hiện tại', 'ACCOUNTING_PERIOD_NOT_FOUND', null, 404);
        }

        return $period;
    }

    public function openPeriod(string $periodCode, string $startDate, string $endDate, ?string $cooperativeId = null): AccountingPeriodModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;
        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi mở kỳ kế toán', 'TENANT_REQUIRED', null, 400);
        }

        if ($startDate > $endDate) {
            throw new DomainException('Ngày bắt đầu kỳ kế toán không được lớn hơn ngày kết thúc', 'INVALID_PERIOD_DATES', null, 422);
        }

        $normalizedCode = strtoupper(trim($periodCode));
        $duplicateCode = AccountingPeriodModel::where('cooperative_id', $coopId)
            ->where('period_code', $normalizedCode)
            ->exists();
        if ($duplicateCode) {
            throw new DomainException("Mã kỳ kế toán [{$normalizedCode}] đã tồn tại", 'DUPLICATE_PERIOD_CODE', null, 409);
        }

        $overlap = AccountingPeriodModel::where('cooperative_id', $coopId)
            ->where('start_date', '<=', $endDate)
            ->where('end_date', '>=', $startDate)
            ->exists();
        if ($overlap) {
            throw new DomainException('Khoảng thời gian của kỳ kế toán bị chồng lấn với kỳ đã có', 'OVERLAPPING_ACCOUNTING_PERIOD', null, 422);
        }

        $period = AccountingPeriodModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopId,
            'period_code' => $normalizedCode,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'status' => 'OPEN',
        ]);

        $this->auditService->log(
            action: 'ACCOUNTING_PERIOD_OPENED',
            entityType: 'AccountingPeriod',
            entityId: $period->id,
            after: $period->toArray(),
            cooperativeId: $coopId
        );

        return $period;
    }

    /**
     * Đánh giá 4 điều kiện kế toán bắt buộc trước khi khóa sổ kỳ (Pre-close Checklist).
     */
    public function evaluatePreCloseChecklist(string $periodId): array
    {
        $period = $this->findPeriodOrFail($periodId);
        $coopId = $period->cooperative_id;
        $startDate = $period->start_date->format('Y-m-d');
        $endDate = $period->end_date->format('Y-m-d');

        // 1. Kỳ liền trước (kết thúc trước start_date) phải đã khóa sổ
        $openPriorPeriods = AccountingPeriodModel::withoutTenantScope()
            ->where('cooperative_id', $coopId)
            ->where('end_date', '<', $startDate)
            ->where('status', '!=', 'CLOSED')
            ->orderBy('start_date')
            ->pluck('period_code')
            ->all();
        $priorClosedOk = count($openPriorPeriods) === 0;

        // 2. Không còn phiếu Thu/Chi DRAFT hoặc APPROVED nằm trong khoảng ngày của kỳ
        $unpostedVouchers = CashTransactionModel::withoutTenantScope()
            ->where('cooperative_id', $coopId)
            ->whereIn('status', ['DRAFT', 'APPROVED'])
            ->whereDate('transaction_date', '>=', $startDate)
            ->whereDate('transaction_date', '<=', $endDate)
            ->orderBy('transaction_date')
            ->get(['voucher_number', 'status', 'transaction_date', 'amount'])
            ->map(fn ($v) => [
                'voucher_number' => $v->voucher_number,
                'status' => $v->status,
                'transaction_date' => $v->transaction_date?->format('Y-m-d'),
                'amount' => (float) $v->amount,
            ])
            ->values()
            ->all();
        $noUnpostedOk = count($unpostedVouchers) === 0;

        // 3. Cân đối Nợ = Có trên Sổ Nhật Ký Chung trong kỳ
        $periodGlTotals = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
            ->where('je.cooperative_id', $coopId)
            ->where('je.status', 'POSTED')
            ->whereDate('je.posting_date', '>=', $startDate)
            ->whereDate('je.posting_date', '<=', $endDate)
            ->selectRaw('COALESCE(SUM(jl.debit_amount), 0) as total_debit, COALESCE(SUM(jl.credit_amount), 0) as total_credit')
            ->first();
        $totalDebit = round((float) ($periodGlTotals->total_debit ?? 0), 2);
        $totalCredit = round((float) ($periodGlTotals->total_credit ?? 0), 2);
        $trialBalancedOk = abs($totalDebit - $totalCredit) < 0.01;

        // 4. Đối soát số dư lũy kế Sổ quỹ (cash_transactions) với Sổ cái (journal_lines TK 111 & 112) đến end_date
        $hasJournalInCoop = DB::table('journal_entries')
            ->where('cooperative_id', $coopId)
            ->where('status', 'POSTED')
            ->whereDate('posting_date', '<=', $endDate)
            ->exists();

        $cb111 = $this->sumCashbookNetUpTo($coopId, $endDate, 'CASH_111');
        $cb112 = $this->sumCashbookNetUpTo($coopId, $endDate, 'BANK_112');
        $gl111 = $this->sumLedgerNetUpTo($coopId, $endDate, '111');
        $gl112 = $this->sumLedgerNetUpTo($coopId, $endDate, '112');

        $diff111 = round($cb111 - $gl111, 2);
        $diff112 = round($cb112 - $gl112, 2);
        $cashbookGlReconciledOk = !$hasJournalInCoop || (abs($diff111) < 1.0 && abs($diff112) < 1.0);

        $checks = [
            [
                'key' => 'previous_period_closed',
                'label' => 'Kỳ kế toán trước đã khóa sổ',
                'passed' => $priorClosedOk,
                'message' => $priorClosedOk
                    ? 'Tất cả các kỳ trước đó đều đã khóa sổ hợp lệ.'
                    : 'Còn kỳ kế toán trước chưa khóa sổ: '.implode(', ', $openPriorPeriods),
                'details' => $openPriorPeriods,
            ],
            [
                'key' => 'no_unposted_cash_vouchers',
                'label' => 'Không còn chứng từ Nháp / Chờ ghi sổ trong kỳ',
                'passed' => $noUnpostedOk,
                'message' => $noUnpostedOk
                    ? 'Tất cả phiếu Thu/Chi trong kỳ đều đã ghi sổ (POSTED).'
                    : 'Còn '.count($unpostedVouchers).' phiếu Thu/Chi chưa ghi sổ (DRAFT/APPROVED) trong kỳ.',
                'details' => $unpostedVouchers,
            ],
            [
                'key' => 'trial_balance_balanced',
                'label' => 'Cân đối Tổng phát sinh Nợ = Tổng phát sinh Có',
                'passed' => $trialBalancedOk,
                'message' => $trialBalancedOk
                    ? 'Tổng Nợ và Tổng Có trong kỳ cân đối tuyệt đối ('.number_format($totalDebit, 0, ',', '.').' ₫).'
                    : 'Phát hiện lệch Nợ/Có trong kỳ (Nợ: '.number_format($totalDebit, 0, ',', '.').' ₫, Có: '.number_format($totalCredit, 0, ',', '.').' ₫).',
                'details' => ['total_debit' => $totalDebit, 'total_credit' => $totalCredit],
            ],
            [
                'key' => 'cashbook_gl_reconciled',
                'label' => 'Đối soát khớp Sổ quỹ (111/112) với Sổ cái kép',
                'passed' => $cashbookGlReconciledOk,
                'message' => $cashbookGlReconciledOk
                    ? 'Số dư Sổ quỹ khớp 100% với Sổ cái TK 111 & TK 112 đến ngày '.$endDate.'.'
                    : 'Phát hiện chênh lệch Sổ quỹ vs Sổ cái (Lệch TK 111: '.number_format($diff111, 0, ',', '.').' ₫, Lệch TK 112: '.number_format($diff112, 0, ',', '.').' ₫).',
                'details' => [
                    'cashbook_111' => $cb111,
                    'gl_111' => $gl111,
                    'diff_111' => $diff111,
                    'cashbook_112' => $cb112,
                    'gl_112' => $gl112,
                    'diff_112' => $diff112,
                ],
            ],
        ];

        $canClose = $priorClosedOk && $noUnpostedOk && $trialBalancedOk && $cashbookGlReconciledOk;

        return [
            'period_id' => $period->id,
            'period_code' => $period->period_code,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'status' => $period->status,
            'can_close' => $canClose,
            'checks' => $checks,
            'summary_preview' => [
                'total_debit' => $totalDebit,
                'total_credit' => $totalCredit,
                'cash_111_closing' => $cb111,
                'bank_112_closing' => $cb112,
                'unposted_vouchers_count' => count($unpostedVouchers),
            ],
        ];
    }

    public function closePeriod(string $periodId): AccountingPeriodModel
    {
        $period = $this->findPeriodOrFail($periodId);

        if ($period->status === 'CLOSED') {
            return $period;
        }

        return DB::transaction(function () use ($period) {
            DB::table('cooperatives')->where('id', $period->cooperative_id)->lockForUpdate()->first();
            $locked = AccountingPeriodModel::withoutTenantScope()
                ->where('id', $period->id)
                ->where('cooperative_id', $period->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$locked) {
                throw new DomainException('Kỳ kế toán không tồn tại', 'PERIOD_NOT_FOUND', null, 404);
            }
            if ($locked->status === 'CLOSED') {
                return $locked;
            }

            $checklist = $this->evaluatePreCloseChecklist($locked->id);
            if (!$checklist['can_close']) {
                $failedMessages = collect($checklist['checks'])
                    ->where('passed', false)
                    ->pluck('message')
                    ->implode(' | ');

                throw new DomainException(
                    "Không thể khóa sổ kỳ [{$locked->period_code}] do chưa đạt điều kiện tiền kiểm: {$failedMessages}",
                    'PRECLOSE_CHECKLIST_FAILED',
                    $checklist,
                    422
                );
            }

            $snapshotHash = $this->sealPeriodBalances($locked);

            $locked->update([
                'status' => 'CLOSED',
                'closed_by' => auth()->check() ? auth()->id() : null,
                'closed_at' => now(),
                'snapshot_hash' => $snapshotHash,
            ]);

            $this->auditService->log(
                action: 'ACCOUNTING_PERIOD_CLOSED',
                entityType: 'AccountingPeriod',
                entityId: $locked->id,
                before: ['status' => 'OPEN'],
                after: [
                    'status' => 'CLOSED',
                    'closed_at' => $locked->closed_at?->toIso8601String(),
                    'snapshot_hash' => $snapshotHash,
                ],
                cooperativeId: $locked->cooperative_id
            );

            return $locked->fresh();
        });
    }

    /**
     * Mở khóa khẩn cấp có kiểm soát: chỉ cho mở ngược từ kỳ CLOSED gần nhất, ghi lý do + Audit Log.
     */
    public function reopenPeriod(string $periodId, string $reason): AccountingPeriodModel
    {
        $period = $this->findPeriodOrFail($periodId);
        if ($period->status !== 'CLOSED') {
            throw new DomainException("Kỳ kế toán [{$period->period_code}] hiện đang mở (OPEN), không cần mở khóa.", 'PERIOD_ALREADY_OPEN', null, 422);
        }

        $trimmedReason = trim($reason);
        if (mb_strlen($trimmedReason) < 10) {
            throw new DomainException('Lý do mở khóa kỳ kế toán phải có tối thiểu 10 ký tự để lưu vết kiểm toán.', 'REOPEN_REASON_TOO_SHORT', null, 422);
        }

        $laterClosed = AccountingPeriodModel::withoutTenantScope()
            ->where('cooperative_id', $period->cooperative_id)
            ->where('start_date', '>', $period->end_date->format('Y-m-d'))
            ->where('status', 'CLOSED')
            ->orderBy('start_date')
            ->pluck('period_code')
            ->all();

        if (!empty($laterClosed)) {
            throw new DomainException(
                'Không thể mở khóa kỳ này khi các kỳ sau vẫn đang khóa sổ: '.implode(', ', $laterClosed).'. Phải mở khóa ngược từ kỳ gần nhất trở về trước.',
                'LATER_PERIOD_STILL_CLOSED',
                ['later_closed_periods' => $laterClosed],
                422
            );
        }

        return DB::transaction(function () use ($period, $trimmedReason) {
            $locked = AccountingPeriodModel::withoutTenantScope()
                ->where('id', $period->id)
                ->where('cooperative_id', $period->cooperative_id)
                ->lockForUpdate()
                ->first();

            $previousHash = $locked->snapshot_hash;

            AccountingPeriodBalanceModel::withoutTenantScope()
                ->where('accounting_period_id', $locked->id)
                ->delete();

            $locked->update([
                'status' => 'OPEN',
                'snapshot_hash' => null,
                'reopened_by' => auth()->check() ? auth()->id() : null,
                'reopened_at' => now(),
                'reopen_reason' => $trimmedReason,
            ]);

            $this->auditService->log(
                action: 'ACCOUNTING_PERIOD_REOPENED',
                entityType: 'AccountingPeriod',
                entityId: $locked->id,
                before: ['status' => 'CLOSED', 'snapshot_hash' => $previousHash],
                after: [
                    'status' => 'OPEN',
                    'reopened_at' => $locked->reopened_at?->toIso8601String(),
                    'reopen_reason' => $trimmedReason,
                ],
                cooperativeId: $locked->cooperative_id
            );

            return $locked->fresh();
        });
    }

    /**
     * Trả về Bảng cân đối số dư đã niêm phong của kỳ + xác thực lại SHA-256 chống sửa lậu DB.
     */
    public function getPeriodBalances(string $periodId): array
    {
        $period = $this->findPeriodOrFail($periodId);
        $accountNames = ChartOfAccountModel::whereNull('cooperative_id')
            ->pluck('account_name', 'account_code')
            ->all();

        $storedRows = AccountingPeriodBalanceModel::withoutTenantScope()
            ->where('accounting_period_id', $period->id)
            ->orderBy('account_code')
            ->get();

        $isSealed = $period->status === 'CLOSED' && $storedRows->isNotEmpty();

        if ($isSealed) {
            $rows = $storedRows->map(fn (AccountingPeriodBalanceModel $b) => [
                'account_code' => $b->account_code,
                'account_name' => $accountNames[$b->account_code] ?? ('Tài khoản '.$b->account_code),
                'opening_debit' => (float) $b->opening_debit,
                'opening_credit' => (float) $b->opening_credit,
                'period_debit' => (float) $b->period_debit,
                'period_credit' => (float) $b->period_credit,
                'closing_debit' => (float) $b->closing_debit,
                'closing_credit' => (float) $b->closing_credit,
            ])->values()->all();

            $recomputedHash = $this->computeBalancesSnapshotHash($period, $rows);
            $hashVerified = !empty($period->snapshot_hash) && hash_equals($period->snapshot_hash, $recomputedHash);
        } else {
            // Live preview cho kỳ OPEN (hoặc kỳ CLOSED lịch sử chưa từng seal trước khi nâng cấp)
            $rows = $this->computePeriodBalancesFromLedger($period, $accountNames);
            $recomputedHash = $this->computeBalancesSnapshotHash($period, $rows);
            $hashVerified = $period->status === 'CLOSED' && !empty($period->snapshot_hash)
                ? hash_equals($period->snapshot_hash, $recomputedHash)
                : null;
        }

        $totals = [
            'opening_debit' => round(collect($rows)->sum('opening_debit'), 2),
            'opening_credit' => round(collect($rows)->sum('opening_credit'), 2),
            'period_debit' => round(collect($rows)->sum('period_debit'), 2),
            'period_credit' => round(collect($rows)->sum('period_credit'), 2),
            'closing_debit' => round(collect($rows)->sum('closing_debit'), 2),
            'closing_credit' => round(collect($rows)->sum('closing_credit'), 2),
        ];

        return [
            'period_id' => $period->id,
            'period_code' => $period->period_code,
            'start_date' => $period->start_date->format('Y-m-d'),
            'end_date' => $period->end_date->format('Y-m-d'),
            'status' => $period->status,
            'is_sealed' => $isSealed,
            'snapshot_hash' => $period->snapshot_hash,
            'hash_verified' => $hashVerified,
            'totals' => $totals,
            'balances' => $rows,
        ];
    }

    /**
     * Bút toán kết chuyển cuối năm tài chính (TK 511, 632, 642 -> TK 911 -> TK 421) theo TT 71/2024/TT-BTC.
     */
    public function executeYearEndClosing(int $year, ?string $cooperativeId = null): array
    {
        ChartOfAccountSeeder::ensureDefaultsExist();

        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;
        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi thực hiện kết chuyển cuối năm', 'TENANT_REQUIRED', null, 400);
        }

        $closingDate = sprintf('%04d-12-31', $year);
        $entryNumber = sprintf('JE-KC-%04d-1231', $year);

        return DB::transaction(function () use ($year, $coopId, $closingDate, $entryNumber) {
            DB::table('cooperatives')->where('id', $coopId)->lockForUpdate()->first();

            $existing = JournalEntryModel::withoutTenantScope()
                ->with('lines')
                ->where('cooperative_id', $coopId)
                ->where('source_type', 'YEAR_END_CLOSING')
                ->whereDate('posting_date', $closingDate)
                ->first();

            if ($existing) {
                return [
                    'financial_year' => $year,
                    'already_closed' => true,
                    'entry_id' => $existing->id,
                    'entry_number' => $existing->entry_number,
                    'posting_date' => $existing->posting_date?->format('Y-m-d'),
                    'lines_count' => $existing->lines->count(),
                    'net_surplus_transferred' => $this->extractTransferredSurplus($existing),
                ];
            }

            // Chặn nếu kỳ chứa ngày 31/12 đã khóa sổ
            $closingPeriod = $this->assertPostingDateOpen($coopId, $closingDate);

            $rows = DB::table('journal_lines as jl')
                ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
                ->where('je.cooperative_id', $coopId)
                ->where('je.status', 'POSTED')
                ->where('je.source_type', '!=', 'YEAR_END_CLOSING')
                ->whereDate('je.posting_date', '>=', sprintf('%04d-01-01', $year))
                ->whereDate('je.posting_date', '<=', $closingDate)
                ->select(
                    'jl.account_code',
                    'jl.partner_scope',
                    DB::raw('SUM(jl.debit_amount) as dr'),
                    DB::raw('SUM(jl.credit_amount) as cr')
                )
                ->groupBy('jl.account_code', 'jl.partner_scope')
                ->get();

            // Gom theo mã TK kiểm soát (511, 632, 642) & phạm vi đối tượng
            $grouped = [];
            foreach ($rows as $r) {
                $ctrl = substr(trim((string) $r->account_code), 0, 3);
                if (!in_array($ctrl, ['511', '632', '642'], true)) {
                    continue;
                }
                $scope = in_array(strtoupper((string) $r->partner_scope), ['EXTERNAL_NON_MEMBER', 'EXTERNAL'], true)
                    ? 'EXTERNAL_NON_MEMBER'
                    : 'INTERNAL_MEMBER';
                $key = "{$ctrl}|{$scope}";
                $grouped[$key] = [
                    'account' => $ctrl,
                    'scope' => $scope,
                    'dr' => ($grouped[$key]['dr'] ?? 0.0) + (float) $r->dr,
                    'cr' => ($grouped[$key]['cr'] ?? 0.0) + (float) $r->cr,
                ];
            }

            $lines = [];
            $netSurplus = 0.0;

            foreach ($grouped as $g) {
                if ($g['account'] === '511') {
                    $netRev = round($g['cr'] - $g['dr'], 2);
                    if ($netRev > 0) {
                        $lines[] = ['account_code' => '511', 'debit_amount' => $netRev, 'credit_amount' => 0, 'partner_scope' => $g['scope']];
                        $lines[] = ['account_code' => '911', 'debit_amount' => 0, 'credit_amount' => $netRev, 'partner_scope' => $g['scope']];
                        $netSurplus += $netRev;
                    } elseif ($netRev < 0) {
                        $absRev = abs($netRev);
                        $lines[] = ['account_code' => '911', 'debit_amount' => $absRev, 'credit_amount' => 0, 'partner_scope' => $g['scope']];
                        $lines[] = ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => $absRev, 'partner_scope' => $g['scope']];
                        $netSurplus -= $absRev;
                    }
                } else {
                    $netExp = round($g['dr'] - $g['cr'], 2);
                    if ($netExp > 0) {
                        $lines[] = ['account_code' => '911', 'debit_amount' => $netExp, 'credit_amount' => 0, 'partner_scope' => $g['scope']];
                        $lines[] = ['account_code' => $g['account'], 'debit_amount' => 0, 'credit_amount' => $netExp, 'partner_scope' => $g['scope']];
                        $netSurplus -= $netExp;
                    } elseif ($netExp < 0) {
                        $absExp = abs($netExp);
                        $lines[] = ['account_code' => $g['account'], 'debit_amount' => $absExp, 'credit_amount' => 0, 'partner_scope' => $g['scope']];
                        $lines[] = ['account_code' => '911', 'debit_amount' => 0, 'credit_amount' => $absExp, 'partner_scope' => $g['scope']];
                        $netSurplus += $absExp;
                    }
                }
            }

            $netSurplus = round($netSurplus, 2);
            if ($netSurplus > 0) {
                $lines[] = ['account_code' => '911', 'debit_amount' => $netSurplus, 'credit_amount' => 0, 'partner_scope' => 'INTERNAL_MEMBER'];
                $lines[] = ['account_code' => '421', 'debit_amount' => 0, 'credit_amount' => $netSurplus, 'partner_scope' => 'INTERNAL_MEMBER'];
            } elseif ($netSurplus < 0) {
                $loss = abs($netSurplus);
                $lines[] = ['account_code' => '421', 'debit_amount' => $loss, 'credit_amount' => 0, 'partner_scope' => 'INTERNAL_MEMBER'];
                $lines[] = ['account_code' => '911', 'debit_amount' => 0, 'credit_amount' => $loss, 'partner_scope' => 'INTERNAL_MEMBER'];
            }

            if (count($lines) < 2) {
                throw new DomainException("Năm tài chính {$year} chưa có phát sinh Doanh thu/Chi phí (TK 511, 632, 642) để kết chuyển cuối năm.", 'NO_PNL_TO_CLOSE', null, 422);
            }

            /** @var JournalPostingService $journalService */
            $journalService = app(JournalPostingService::class);
            $entry = $journalService->postEntry(
                cooperativeId: $coopId,
                postingDate: $closingDate,
                sourceType: 'YEAR_END_CLOSING',
                sourceId: null,
                description: "Bút toán kết chuyển doanh thu, chi phí xác định kết quả hoạt động năm tài chính {$year} (TK 911 -> TK 421)",
                lines: $lines,
                entryNumber: $entryNumber
            );

            if ($closingPeriod) {
                $closingPeriod->update(['closing_journal_entry_id' => $entry->id]);
            }

            $this->auditService->log(
                action: 'YEAR_END_CLOSING_EXECUTED',
                entityType: 'JournalEntry',
                entityId: $entry->id,
                after: [
                    'financial_year' => $year,
                    'entry_number' => $entry->entry_number,
                    'net_surplus_transferred' => $netSurplus,
                ],
                cooperativeId: $coopId
            );

            return [
                'financial_year' => $year,
                'already_closed' => false,
                'entry_id' => $entry->id,
                'entry_number' => $entry->entry_number,
                'posting_date' => $closingDate,
                'lines_count' => $entry->lines->count(),
                'net_surplus_transferred' => $netSurplus,
            ];
        });
    }

    /**
     * Niêm phong lại số dư cho các kỳ đã CLOSED (hữu ích khi backfill lịch sử 2023–2025).
     */
    public function sealPeriodBalances(AccountingPeriodModel $period): string
    {
        $accountNames = ChartOfAccountModel::whereNull('cooperative_id')
            ->pluck('account_name', 'account_code')
            ->all();

        $rows = $this->computePeriodBalancesFromLedger($period, $accountNames);
        $snapshotHash = $this->computeBalancesSnapshotHash($period, $rows);

        AccountingPeriodBalanceModel::withoutTenantScope()
            ->where('accounting_period_id', $period->id)
            ->delete();

        foreach ($rows as $row) {
            AccountingPeriodBalanceModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $period->cooperative_id,
                'accounting_period_id' => $period->id,
                'account_code' => $row['account_code'],
                'opening_debit' => $row['opening_debit'],
                'opening_credit' => $row['opening_credit'],
                'period_debit' => $row['period_debit'],
                'period_credit' => $row['period_credit'],
                'closing_debit' => $row['closing_debit'],
                'closing_credit' => $row['closing_credit'],
                'snapshot_hash' => $snapshotHash,
            ]);
        }

        return $snapshotHash;
    }

    /**
     * Blocks backdated financial/stock/settlement postings if the target date falls inside a CLOSED period.
     */
    public function assertPostingDateOpen(?string $cooperativeId, string $postingDate): ?AccountingPeriodModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;
        if (empty($coopId)) {
            return null;
        }

        $date = substr($postingDate, 0, 10);

        $period = AccountingPeriodModel::where('cooperative_id', $coopId)
            ->where('start_date', '<=', $date)
            ->where('end_date', '>=', $date)
            ->first();

        if ($period && $period->status === 'CLOSED') {
            throw new DomainException(
                "Kỳ kế toán [{$period->period_code}] chứa ngày [{$date}] đã khóa sổ (CLOSED). Không thể hạch toán hoặc phát sinh giao dịch vào kỳ đã khóa!",
                'ACCOUNTING_PERIOD_CLOSED',
                ['period_id' => $period->id, 'period_code' => $period->period_code, 'posting_date' => $date],
                422
            );
        }

        return $period;
    }

    private function computePeriodBalancesFromLedger(AccountingPeriodModel $period, array $accountNames): array
    {
        $coopId = $period->cooperative_id;
        $startDate = $period->start_date->format('Y-m-d');
        $endDate = $period->end_date->format('Y-m-d');

        $openingRaw = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
            ->where('je.cooperative_id', $coopId)
            ->where('je.status', 'POSTED')
            ->whereDate('je.posting_date', '<', $startDate)
            ->select('jl.account_code', DB::raw('SUM(jl.debit_amount) as dr'), DB::raw('SUM(jl.credit_amount) as cr'))
            ->groupBy('jl.account_code')
            ->get();

        $periodRaw = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
            ->where('je.cooperative_id', $coopId)
            ->where('je.status', 'POSTED')
            ->whereDate('je.posting_date', '>=', $startDate)
            ->whereDate('je.posting_date', '<=', $endDate)
            ->select('jl.account_code', DB::raw('SUM(jl.debit_amount) as dr'), DB::raw('SUM(jl.credit_amount) as cr'))
            ->groupBy('jl.account_code')
            ->get();

        $map = [];
        foreach ($openingRaw as $r) {
            $code = substr(trim((string) $r->account_code), 0, 3);
            $map[$code]['open_net'] = ($map[$code]['open_net'] ?? 0.0) + ((float) $r->dr - (float) $r->cr);
        }
        foreach ($periodRaw as $r) {
            $code = substr(trim((string) $r->account_code), 0, 3);
            $map[$code]['per_dr'] = ($map[$code]['per_dr'] ?? 0.0) + (float) $r->dr;
            $map[$code]['per_cr'] = ($map[$code]['per_cr'] ?? 0.0) + (float) $r->cr;
        }

        ksort($map);
        $rows = [];
        foreach ($map as $code => $vals) {
            $openNet = round($vals['open_net'] ?? 0.0, 2);
            $openDr = $openNet > 0 ? $openNet : 0.0;
            $openCr = $openNet < 0 ? abs($openNet) : 0.0;

            $perDr = round($vals['per_dr'] ?? 0.0, 2);
            $perCr = round($vals['per_cr'] ?? 0.0, 2);

            $closeNet = round($openNet + $perDr - $perCr, 2);
            $closeDr = $closeNet > 0 ? $closeNet : 0.0;
            $closeCr = $closeNet < 0 ? abs($closeNet) : 0.0;

            if ($openDr == 0.0 && $openCr == 0.0 && $perDr == 0.0 && $perCr == 0.0) {
                continue;
            }

            $rows[] = [
                'account_code' => $code,
                'account_name' => $accountNames[$code] ?? ('Tài khoản '.$code),
                'opening_debit' => $openDr,
                'opening_credit' => $openCr,
                'period_debit' => $perDr,
                'period_credit' => $perCr,
                'closing_debit' => $closeDr,
                'closing_credit' => $closeCr,
            ];
        }

        return $rows;
    }

    private function computeBalancesSnapshotHash(AccountingPeriodModel $period, array $rows): string
    {
        $canonical = [
            'cooperative_id' => $period->cooperative_id,
            'period_id' => $period->id,
            'period_code' => $period->period_code,
            'start_date' => $period->start_date->format('Y-m-d'),
            'end_date' => $period->end_date->format('Y-m-d'),
            'balances' => array_map(fn ($r) => [
                'account_code' => (string) $r['account_code'],
                'opening_debit' => number_format((float) $r['opening_debit'], 2, '.', ''),
                'opening_credit' => number_format((float) $r['opening_credit'], 2, '.', ''),
                'period_debit' => number_format((float) $r['period_debit'], 2, '.', ''),
                'period_credit' => number_format((float) $r['period_credit'], 2, '.', ''),
                'closing_debit' => number_format((float) $r['closing_debit'], 2, '.', ''),
                'closing_credit' => number_format((float) $r['closing_credit'], 2, '.', ''),
            ], $rows),
        ];

        return hash('sha256', (string) json_encode($canonical, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    private function sumCashbookNetUpTo(string $coopId, string $endDate, string $channel): float
    {
        // Khớp nguyên tắc thời điểm hạch toán với Sổ cái (GL):
        // Phiếu gốc (status = REVERSED) và phiếu đảo (reversal_of_id != null, status = POSTED)
        // đều tác động tại đúng ngày transaction_date của từng phiếu (tránh lệch kỳ khi đảo sang kỳ sau).
        $base = CashTransactionModel::withoutTenantScope()
            ->where('cooperative_id', $coopId)
            ->whereIn('status', ['POSTED', 'REVERSED'])
            ->whereDate('transaction_date', '<=', $endDate);

        if ($channel === 'CASH_111') {
            $base->where(function ($q) {
                $q->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
            });
        } else {
            $base->where('fund_channel', 'BANK_112');
        }

        $inc = (float) (clone $base)->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $exp = (float) (clone $base)->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');

        return round($inc - $exp, 2);
    }

    private function sumLedgerNetUpTo(string $coopId, string $endDate, string $prefix): float
    {
        $row = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
            ->where('je.cooperative_id', $coopId)
            ->where('je.status', 'POSTED')
            ->whereDate('je.posting_date', '<=', $endDate)
            ->where('jl.account_code', 'like', $prefix.'%')
            ->selectRaw('COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0) as net')
            ->first();

        return round((float) ($row->net ?? 0), 2);
    }

    private function extractTransferredSurplus(JournalEntryModel $entry): float
    {
        $line421 = $entry->lines->firstWhere('account_code', '421');
        if (!$line421) {
            return 0.0;
        }

        return round((float) $line421->credit_amount - (float) $line421->debit_amount, 2);
    }
}
