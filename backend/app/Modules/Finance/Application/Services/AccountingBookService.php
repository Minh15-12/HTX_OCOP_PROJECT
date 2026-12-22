<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Database\Seeders\ChartOfAccountSeeder;
use Illuminate\Support\Facades\DB;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ChartOfAccountModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;

/**
 * Dịch vụ kết xuất Sổ sách kế toán chuẩn Thông tư 71/2024/TT-BTC và Báo cáo Tài chính Mùa vụ:
 *  1. Sổ quỹ tiền mặt (Mẫu S05-HTX — TK 111) & Sổ tiền gửi ngân hàng (Mẫu S07-HTX — TK 112)
 *  2. Sổ chi tiết tài khoản (Account Ledger) có số dư đầu kỳ / phát sinh / lũy kế / cuối kỳ
 *  3. Báo cáo Tài chính Mùa vụ (Tổng hợp sản lượng, quyết toán, phí dịch vụ, cấn trừ & công nợ)
 *
 * Lưu ý: Tách biệt hoàn toàn với BCTC B01/B02/B03-HTX (thuộc ReportModule) để tránh trùng lặp.
 */
class AccountingBookService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly CashTransactionService $cashTransactionService
    ) {}

    /**
     * Sổ quỹ Tiền mặt (Mẫu S05-HTX — CASH_111) hoặc Sổ Tiền gửi Ngân hàng (Mẫu S07-HTX — BANK_112).
     */
    public function getCashBookLedger(array $filters = [], ?string $cooperativeId = null): array
    {
        ChartOfAccountSeeder::ensureDefaultsExist();

        $coopId = $this->resolveCooperativeId($cooperativeId);
        $channel = strtoupper((string) ($filters['fund_channel'] ?? 'CASH_111')) === 'BANK_112'
            ? 'BANK_112'
            : 'CASH_111';
        $accountPrefix = $channel === 'BANK_112' ? '112' : '111';
        $bookCode = $channel === 'BANK_112' ? 'S07-HTX' : 'S05-HTX';
        $bookName = $channel === 'BANK_112'
            ? 'Sổ Tiền gửi Ngân hàng (Mẫu S07-HTX — TK 112)'
            : 'Sổ Quỹ Tiền mặt (Mẫu S05-HTX — TK 111)';

        $window = $this->cashTransactionService->resolveDateWindow($filters, $coopId);
        $dateFrom = $window['date_from'];
        $dateTo = $window['date_to'];

        $makeBase = function () use ($coopId, $channel) {
            $q = CashTransactionModel::withoutTenantScope()
                ->where('cooperative_id', $coopId)
                ->whereIn('status', ['POSTED', 'REVERSED']);
            if ($channel === 'CASH_111') {
                $q->where(function ($sub) {
                    $sub->where('fund_channel', 'CASH_111')->orWhereNull('fund_channel');
                });
            } else {
                $q->where('fund_channel', 'BANK_112');
            }

            return $q;
        };

        $openingBalance = 0.0;
        if (!empty($dateFrom)) {
            $openQuery = (clone $makeBase())->whereDate('transaction_date', '<', $dateFrom);
            $openIn = (float) (clone $openQuery)->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
            $openOut = (float) (clone $openQuery)->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
            $openingBalance = round($openIn - $openOut, 2);
        }

        $periodQuery = $makeBase()
            ->orderBy('transaction_date', 'asc')
            ->orderBy('created_at', 'asc')
            ->orderBy('id', 'asc');
        if (!empty($dateFrom)) {
            $periodQuery->whereDate('transaction_date', '>=', $dateFrom);
        }
        if (!empty($dateTo)) {
            $periodQuery->whereDate('transaction_date', '<=', $dateTo);
        }

        $txs = $periodQuery->get();

        // Nạp bút toán Sổ cái tương ứng để lấy TK đối ứng chuẩn TT 71/2024
        $txIds = $txs->pluck('id')->all();
        $entryNumbers = $txs->pluck('voucher_number')->filter()->map(fn ($v) => 'JE-'.$v)->all();

        $jeMapBySource = [];
        $jeMapByNum = [];
        if (!empty($txIds) || !empty($entryNumbers)) {
            $entries = JournalEntryModel::withoutTenantScope()
                ->with('lines')
                ->where('cooperative_id', $coopId)
                ->where(function ($q) use ($txIds, $entryNumbers) {
                    if (!empty($txIds)) {
                        $q->whereIn('source_id', $txIds);
                    }
                    if (!empty($entryNumbers)) {
                        $q->orWhereIn('entry_number', $entryNumbers);
                    }
                })
                ->get();

            foreach ($entries as $entry) {
                if (!empty($entry->source_id) && !isset($jeMapBySource[$entry->source_id])) {
                    $jeMapBySource[$entry->source_id] = $entry;
                }
                if (!empty($entry->entry_number) && !isset($jeMapByNum[$entry->entry_number])) {
                    $jeMapByNum[$entry->entry_number] = $entry;
                }
            }
        }

        $running = $openingBalance;
        $totalReceipt = 0.0;
        $totalPayment = 0.0;
        $rows = [];

        foreach ($txs as $tx) {
            $isIncome = in_array(strtoupper((string) $tx->transaction_type), ['INCOME', 'RECEIPT'], true);
            $receipt = $isIncome ? round((float) $tx->amount, 2) : 0.0;
            $payment = !$isIncome ? round((float) $tx->amount, 2) : 0.0;

            $totalReceipt = round($totalReceipt + $receipt, 2);
            $totalPayment = round($totalPayment + $payment, 2);
            $running = round($running + $receipt - $payment, 2);

            $matchedEntry = $jeMapBySource[$tx->id] ?? $jeMapByNum['JE-'.$tx->voucher_number] ?? null;
            $contraAccounts = [];
            if ($matchedEntry) {
                foreach ($matchedEntry->lines as $line) {
                    $code = trim((string) $line->account_code);
                    if (!str_starts_with($code, $accountPrefix)) {
                        $contraAccounts[] = $code;
                    }
                }
                $contraAccounts = array_values(array_unique($contraAccounts));
            }

            $rows[] = [
                'id' => $tx->id,
                'transaction_date' => $tx->transaction_date?->format('Y-m-d'),
                'voucher_number' => $tx->voucher_number,
                'receipt_voucher' => $isIncome ? $tx->voucher_number : null,
                'payment_voucher' => !$isIncome ? $tx->voucher_number : null,
                'payer_payee' => $tx->payer_payee,
                'category' => $tx->category,
                'description' => $tx->description,
                'status' => $tx->status,
                'is_reversal' => !empty($tx->reversal_of_id),
                'contra_accounts' => $contraAccounts,
                'journal_entry_number' => $matchedEntry?->entry_number,
                'receipt_amount' => $receipt,
                'payment_amount' => $payment,
                'running_balance' => $running,
            ];
        }

        $closingBalance = round($openingBalance + $totalReceipt - $totalPayment, 2);

        // Đối chiếu với Sổ cái TK 111 / TK 112 đến ngày cuối kỳ (date_to)
        $glQuery = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
            ->where('je.cooperative_id', $coopId)
            ->where('je.status', 'POSTED')
            ->where('jl.account_code', 'like', $accountPrefix.'%');
        if (!empty($dateTo)) {
            $glQuery->whereDate('je.posting_date', '<=', $dateTo);
        }
        $glRow = $glQuery->selectRaw('COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0) as net')->first();
        $glClosingBalance = round((float) ($glRow->net ?? 0), 2);
        $reconciliationDiff = round($closingBalance - $glClosingBalance, 2);

        return [
            'book_code' => $bookCode,
            'book_name' => $bookName,
            'fund_channel' => $channel,
            'account_code' => $accountPrefix,
            'date_from' => $dateFrom,
            'date_to' => $dateTo,
            'period_code' => $window['period_code'],
            'opening_balance' => $openingBalance,
            'total_receipt' => $totalReceipt,
            'total_payment' => $totalPayment,
            'closing_balance' => $closingBalance,
            'gl_closing_balance' => $glClosingBalance,
            'reconciliation_diff' => $reconciliationDiff,
            'is_reconciled' => abs($reconciliationDiff) < 0.01,
            'entries_count' => count($rows),
            'entries' => $rows,
        ];
    }

    /**
     * Sổ chi tiết Tài khoản (Account Ledger — Chuẩn TT 71/2024/TT-BTC).
     */
    public function getAccountLedger(array $filters = [], ?string $cooperativeId = null): array
    {
        ChartOfAccountSeeder::ensureDefaultsExist();

        $coopId = $this->resolveCooperativeId($cooperativeId);
        $accountCode = trim((string) ($filters['account_code'] ?? '111'));
        $memberId = !empty($filters['member_id']) ? (string) $filters['member_id'] : null;

        $window = $this->cashTransactionService->resolveDateWindow($filters, $coopId);
        $dateFrom = $window['date_from'];
        $dateTo = $window['date_to'];

        $accounts = ChartOfAccountModel::query()
            ->where(function ($q) use ($coopId) {
                $q->whereNull('cooperative_id')->orWhere('cooperative_id', $coopId);
            })
            ->where('is_active', true)
            ->orderBy('account_code', 'asc')
            ->get(['account_code', 'account_name', 'account_type', 'normal_balance', 'track_member']);

        $selectedAccount = $accounts->firstWhere('account_code', $accountCode)
            ?? $accounts->firstWhere('account_code', substr($accountCode, 0, 3));

        $openingNet = 0.0;
        if (!empty($dateFrom)) {
            $openQuery = DB::table('journal_lines as jl')
                ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
                ->where('je.cooperative_id', $coopId)
                ->where('je.status', 'POSTED')
                ->where('jl.account_code', 'like', $accountCode.'%')
                ->whereDate('je.posting_date', '<', $dateFrom);
            if ($memberId) {
                $openQuery->where('jl.member_id', $memberId);
            }
            $openRow = $openQuery->selectRaw('COALESCE(SUM(jl.debit_amount - jl.credit_amount), 0) as net')->first();
            $openingNet = round((float) ($openRow->net ?? 0), 2);
        }

        $openingDebit = $openingNet > 0 ? $openingNet : 0.0;
        $openingCredit = $openingNet < 0 ? abs($openingNet) : 0.0;

        $linesQuery = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
            ->where('je.cooperative_id', $coopId)
            ->where('je.status', 'POSTED')
            ->where('jl.account_code', 'like', $accountCode.'%');

        if (!empty($dateFrom)) {
            $linesQuery->whereDate('je.posting_date', '>=', $dateFrom);
        }
        if (!empty($dateTo)) {
            $linesQuery->whereDate('je.posting_date', '<=', $dateTo);
        }
        if ($memberId) {
            $linesQuery->where('jl.member_id', $memberId);
        }

        $rawLines = $linesQuery
            ->select(
                'jl.id as line_id',
                'jl.journal_entry_id',
                'jl.account_code',
                'jl.debit_amount',
                'jl.credit_amount',
                'jl.member_id',
                'jl.partner_scope',
                'je.entry_number',
                'je.posting_date',
                'je.source_type',
                'je.description'
            )
            ->orderBy('je.posting_date', 'asc')
            ->orderBy('je.created_at', 'asc')
            ->orderBy('jl.id', 'asc')
            ->get();

        // Nạp TK đối ứng theo journal_entry_id và tên xã viên
        $entryIds = $rawLines->pluck('journal_entry_id')->unique()->values()->all();
        $contraMap = [];
        if (!empty($entryIds)) {
            $allSiblingLines = DB::table('journal_lines')
                ->whereIn('journal_entry_id', $entryIds)
                ->get(['journal_entry_id', 'account_code']);
            foreach ($allSiblingLines as $sl) {
                $c = trim((string) $sl->account_code);
                if (!str_starts_with($c, $accountCode)) {
                    $contraMap[$sl->journal_entry_id][] = $c;
                }
            }
        }

        $memberIds = $rawLines->pluck('member_id')->filter()->unique()->values()->all();
        $memberNames = [];
        if (!empty($memberIds)) {
            foreach (MemberModel::withoutTenantScope()->whereIn('id', $memberIds)->get(['id', 'member_code', 'identity_information']) as $m) {
                $fullName = $m->identity_information['full_name'] ?? $m->member_code;
                $memberNames[$m->id] = "{$fullName} ({$m->member_code})";
            }
        }

        $runningNet = $openingNet;
        $periodDebit = 0.0;
        $periodCredit = 0.0;
        $rows = [];

        foreach ($rawLines as $rl) {
            $dr = round((float) $rl->debit_amount, 2);
            $cr = round((float) $rl->credit_amount, 2);
            $periodDebit = round($periodDebit + $dr, 2);
            $periodCredit = round($periodCredit + $cr, 2);
            $runningNet = round($runningNet + $dr - $cr, 2);

            $rows[] = [
                'line_id' => $rl->line_id,
                'entry_number' => $rl->entry_number,
                'posting_date' => substr((string) $rl->posting_date, 0, 10),
                'source_type' => $rl->source_type,
                'description' => $rl->description,
                'account_code' => $rl->account_code,
                'contra_accounts' => array_values(array_unique($contraMap[$rl->journal_entry_id] ?? [])),
                'member_id' => $rl->member_id,
                'member_name' => $rl->member_id ? ($memberNames[$rl->member_id] ?? null) : null,
                'partner_scope' => $rl->partner_scope,
                'debit_amount' => $dr,
                'credit_amount' => $cr,
                'running_debit' => $runningNet > 0 ? $runningNet : 0.0,
                'running_credit' => $runningNet < 0 ? abs($runningNet) : 0.0,
            ];
        }

        $closingDebit = $runningNet > 0 ? $runningNet : 0.0;
        $closingCredit = $runningNet < 0 ? abs($runningNet) : 0.0;

        return [
            'account' => [
                'account_code' => $selectedAccount?->account_code ?? $accountCode,
                'account_name' => $selectedAccount?->account_name ?? ('Tài khoản '.$accountCode),
                'account_type' => $selectedAccount?->account_type ?? 'OTHER',
                'normal_balance' => $selectedAccount?->normal_balance ?? 'DEBIT',
            ],
            'date_from' => $dateFrom,
            'date_to' => $dateTo,
            'member_id' => $memberId,
            'opening_debit' => $openingDebit,
            'opening_credit' => $openingCredit,
            'period_debit' => $periodDebit,
            'period_credit' => $periodCredit,
            'closing_debit' => $closingDebit,
            'closing_credit' => $closingCredit,
            'entries_count' => count($rows),
            'entries' => $rows,
            'accounts' => $accounts->map(fn ($a) => [
                'account_code' => $a->account_code,
                'account_name' => $a->account_name,
                'account_type' => $a->account_type,
                'normal_balance' => $a->normal_balance,
                'track_member' => (bool) $a->track_member,
            ])->values()->all(),
        ];
    }

    /**
     * Báo cáo Tài chính Mùa vụ:
     * Tổng hợp sản lượng KCS, tình trạng quyết toán, phí dịch vụ HTX, cấn trừ nợ 136,
     * thực chi tiền mặt/ngân hàng/phải trả 336 và tỷ lệ thu hồi công nợ mùa vụ.
     */
    public function getSeasonFinancialSummary(array $filters = [], ?string $cooperativeId = null): array
    {
        $coopId = $this->resolveCooperativeId($cooperativeId);
        $selectedSeasonId = !empty($filters['crop_season_id']) ? (string) $filters['crop_season_id'] : null;

        $seasonsQuery = CropSeasonModel::query()
            ->whereHas('productionUnit', function ($q) use ($coopId) {
                $q->withoutTenantScope()->where('cooperative_id', $coopId);
            })
            ->with(['productionUnit' => fn ($q) => $q->withoutTenantScope()])
            ->orderByDesc('start_date');

        if ($selectedSeasonId) {
            $seasonsQuery->where('id', $selectedSeasonId);
        }

        $seasons = $seasonsQuery->get();
        $seasonIds = $seasons->pluck('id')->all();

        // Nạp harvests thuộc các mùa vụ này
        $harvestsBySeason = $seasonIds
            ? HarvestModel::query()->whereIn('crop_season_id', $seasonIds)->get()->groupBy('crop_season_id')
            : collect();

        // Nạp plot -> member mapping để phân bổ chi tiết theo xã viên
        $allPlotIds = $harvestsBySeason->flatten()->pluck('plot_id')->filter()->unique()->values()->all();
        $plotToMember = $allPlotIds
            ? MemberPlotAssignmentModel::query()->whereIn('plot_id', $allPlotIds)->pluck('member_id', 'plot_id')->all()
            : [];

        // Nạp công nợ gắn với các mùa vụ
        $debtsBySeason = $seasonIds
            ? ReceivablePayableModel::withoutTenantScope()
                ->where('cooperative_id', $coopId)
                ->whereIn('crop_season_id', $seasonIds)
                ->get()
                ->groupBy('crop_season_id')
            : collect();

        // Nạp thông tin xã viên liên quan
        $memberIds = array_values(array_unique(array_merge(
            array_values($plotToMember),
            $debtsBySeason->flatten()->pluck('member_id')->filter()->all()
        )));
        $membersMap = [];
        if (!empty($memberIds)) {
            foreach (MemberModel::withoutTenantScope()->whereIn('id', $memberIds)->get(['id', 'member_code', 'identity_information']) as $m) {
                $membersMap[$m->id] = [
                    'member_id' => $m->id,
                    'member_code' => $m->member_code,
                    'member_name' => $m->identity_information['full_name'] ?? $m->member_code,
                ];
            }
        }

        // Nạp phiếu chi quyết toán mùa vụ của HTX để thống kê kênh chi (111 / 112 / 336)
        $settlementTxs = CashTransactionModel::withoutTenantScope()
            ->where('cooperative_id', $coopId)
            ->where('category', 'QUYET_TOAN_MUA_VU')
            ->whereIn('status', ['POSTED'])
            ->get();

        $seasonSummaries = [];
        $totals = [
            'total_seasons' => $seasons->count(),
            'total_harvests' => 0,
            'settled_harvests' => 0,
            'unsettled_harvests' => 0,
            'total_grade_a_kg' => 0.0,
            'total_grade_b_kg' => 0.0,
            'total_reject_kg' => 0.0,
            'over_quota_held_kg' => 0.0,
            'gross_produce_value' => 0.0,
            'service_fee' => 0.0,
            'debt_offset' => 0.0,
            'net_payout_cash' => 0.0,
            'net_payout_bank' => 0.0,
            'net_payout_payable_336' => 0.0,
            'total_net_payout' => 0.0,
            'receivable_original' => 0.0,
            'receivable_outstanding' => 0.0,
            'payable_outstanding' => 0.0,
        ];

        foreach ($seasons as $season) {
            $harvests = $harvestsBySeason->get($season->id, collect());
            $debts = $debtsBySeason->get($season->id, collect());

            $sGradeA = 0.0;
            $sGradeB = 0.0;
            $sReject = 0.0;
            $sHeldKg = 0.0;
            $sSettledCount = 0;
            $sUnsettledCount = 0;
            $memberBuckets = [];

            foreach ($harvests as $h) {
                $qi = is_array($h->quality_information) ? $h->quality_information : [];
                $isSettled = !empty($qi['is_settled']);
                $gA = (float) $h->grade_a_kg;
                $gB = (float) $h->grade_b_kg;
                $rej = (float) $h->reject_kg;
                $held = 0.0;
                if ($h->is_over_quota && in_array($h->quota_audit_status, ['NEEDS_RECONCILIATION', 'REJECTED'], true)) {
                    $held = (float) ($h->quota_excess_kg ?? 0);
                } elseif (!empty($qi['withheld_excess_kg']) && empty($qi['withheld_excess_settled'])) {
                    $held = (float) $qi['withheld_excess_kg'];
                }

                $sGradeA += $gA;
                $sGradeB += $gB;
                $sReject += $rej;
                $sHeldKg += $held;
                if ($isSettled) {
                    $sSettledCount++;
                } else {
                    $sUnsettledCount++;
                }

                $mId = $plotToMember[$h->plot_id] ?? null;
                if ($mId) {
                    if (!isset($memberBuckets[$mId])) {
                        $mInfo = $membersMap[$mId] ?? ['member_id' => $mId, 'member_code' => '---', 'member_name' => 'Xã viên'];
                        $memberBuckets[$mId] = array_merge($mInfo, [
                            'settled_harvests' => 0,
                            'unsettled_harvests' => 0,
                            'grade_a_kg' => 0.0,
                            'grade_b_kg' => 0.0,
                            'unsettled_grade_a_kg' => 0.0,
                            'unsettled_grade_b_kg' => 0.0,
                            'held_excess_kg' => 0.0,
                            'gross_settled_value' => 0.0,
                            'service_fee' => 0.0,
                            'debt_offset' => 0.0,
                            'net_payout' => 0.0,
                            'receivable_outstanding' => 0.0,
                        ]);
                    }
                    $memberBuckets[$mId]['grade_a_kg'] += $gA;
                    $memberBuckets[$mId]['grade_b_kg'] += $gB;
                    $memberBuckets[$mId]['held_excess_kg'] += $held;
                    if ($isSettled) {
                        $memberBuckets[$mId]['settled_harvests']++;
                    } else {
                        $memberBuckets[$mId]['unsettled_harvests']++;
                        $memberBuckets[$mId]['unsettled_grade_a_kg'] += $gA;
                        $memberBuckets[$mId]['unsettled_grade_b_kg'] += $gB;
                    }
                }
            }

            // Tổng hợp quyết toán từ chứng từ chi QUYET_TOAN_MUA_VU gắn crop_season_id
            $sGross = 0.0;
            $sFee = 0.0;
            $sOffset = 0.0;
            $sCash = 0.0;
            $sBank = 0.0;
            $sPayable336 = 0.0;

            foreach ($settlementTxs as $stx) {
                $ev = is_array($stx->evidence_reference) ? $stx->evidence_reference : [];
                $txSeasonId = $ev['season_id'] ?? $ev['crop_season_id'] ?? null;
                if ($txSeasonId !== $season->id) {
                    continue;
                }
                $net = round((float) $stx->amount, 2);
                $fee = round((float) ($ev['service_fee'] ?? 0), 2);
                $off = round((float) ($ev['debt_offset'] ?? $ev['total_debt_offset'] ?? 0), 2);
                $gross = round((float) ($ev['gross_produce_value'] ?? $ev['gross_amount'] ?? ($net + $fee + $off)), 2);
                $chan = $stx->fund_channel ?? 'CASH_111';

                $sGross = round($sGross + $gross, 2);
                $sFee = round($sFee + $fee, 2);
                $sOffset = round($sOffset + $off, 2);
                if ($chan === 'BANK_112') {
                    $sBank = round($sBank + $net, 2);
                } else {
                    $sCash = round($sCash + $net, 2);
                }

                if ($stx->member_id && isset($memberBuckets[$stx->member_id])) {
                    $memberBuckets[$stx->member_id]['gross_settled_value'] += $gross;
                    $memberBuckets[$stx->member_id]['service_fee'] += $fee;
                    $memberBuckets[$stx->member_id]['debt_offset'] += $off;
                    $memberBuckets[$stx->member_id]['net_payout'] += $net;
                }
            }

            // Cộng thêm khoản phải trả xã viên TK 336 (quyết toán chưa chi tiền mặt/ngân hàng)
            $sRecOrig = 0.0;
            $sRecOut = 0.0;
            $sPayOut = 0.0;

            foreach ($debts as $d) {
                if ($d->debt_type === 'RECEIVABLE') {
                    $sRecOrig = round($sRecOrig + (float) $d->original_amount, 2);
                    $sRecOut = round($sRecOut + (float) $d->outstanding_amount, 2);
                    if ($d->member_id && isset($memberBuckets[$d->member_id])) {
                        $memberBuckets[$d->member_id]['receivable_outstanding'] += (float) $d->outstanding_amount;
                    }
                } elseif ($d->debt_type === 'PAYABLE') {
                    $sPayOut = round($sPayOut + (float) $d->outstanding_amount, 2);
                    if ($d->counterparty_type === 'MEMBER') {
                        $sPayable336 = round($sPayable336 + (float) $d->original_amount, 2);
                    }
                }
            }

            $sTotalNet = round($sCash + $sBank + $sPayable336, 2);
            $recoveryRate = $sRecOrig > 0
                ? round((($sRecOrig - $sRecOut) / $sRecOrig) * 100, 1)
                : 100.0;

            $seasonRow = [
                'season_id' => $season->id,
                'season_name' => $season->name,
                'crop' => $season->crop,
                'status' => $season->status,
                'start_date' => $season->start_date?->format('Y-m-d'),
                'expected_end_date' => $season->expected_end_date?->format('Y-m-d'),
                'production_unit_name' => $season->productionUnit?->name,
                'total_harvests' => $harvests->count(),
                'settled_harvests' => $sSettledCount,
                'unsettled_harvests' => $sUnsettledCount,
                'total_grade_a_kg' => round($sGradeA, 2),
                'total_grade_b_kg' => round($sGradeB, 2),
                'total_reject_kg' => round($sReject, 2),
                'over_quota_held_kg' => round($sHeldKg, 2),
                'gross_produce_value' => $sGross,
                'service_fee' => $sFee,
                'debt_offset' => $sOffset,
                'net_payout_cash' => $sCash,
                'net_payout_bank' => $sBank,
                'net_payout_payable_336' => $sPayable336,
                'total_net_payout' => $sTotalNet,
                'receivable_original' => $sRecOrig,
                'receivable_outstanding' => $sRecOut,
                'debt_recovery_rate_pct' => $recoveryRate,
                'payable_outstanding' => $sPayOut,
                'members' => array_values($memberBuckets),
            ];

            $seasonSummaries[] = $seasonRow;

            $totals['total_harvests'] += $seasonRow['total_harvests'];
            $totals['settled_harvests'] += $sSettledCount;
            $totals['unsettled_harvests'] += $sUnsettledCount;
            $totals['total_grade_a_kg'] = round($totals['total_grade_a_kg'] + $sGradeA, 2);
            $totals['total_grade_b_kg'] = round($totals['total_grade_b_kg'] + $sGradeB, 2);
            $totals['total_reject_kg'] = round($totals['total_reject_kg'] + $sReject, 2);
            $totals['over_quota_held_kg'] = round($totals['over_quota_held_kg'] + $sHeldKg, 2);
            $totals['gross_produce_value'] = round($totals['gross_produce_value'] + $sGross, 2);
            $totals['service_fee'] = round($totals['service_fee'] + $sFee, 2);
            $totals['debt_offset'] = round($totals['debt_offset'] + $sOffset, 2);
            $totals['net_payout_cash'] = round($totals['net_payout_cash'] + $sCash, 2);
            $totals['net_payout_bank'] = round($totals['net_payout_bank'] + $sBank, 2);
            $totals['net_payout_payable_336'] = round($totals['net_payout_payable_336'] + $sPayable336, 2);
            $totals['total_net_payout'] = round($totals['total_net_payout'] + $sTotalNet, 2);
            $totals['receivable_original'] = round($totals['receivable_original'] + $sRecOrig, 2);
            $totals['receivable_outstanding'] = round($totals['receivable_outstanding'] + $sRecOut, 2);
            $totals['payable_outstanding'] = round($totals['payable_outstanding'] + $sPayOut, 2);
        }

        $totals['debt_recovery_rate_pct'] = $totals['receivable_original'] > 0
            ? round((($totals['receivable_original'] - $totals['receivable_outstanding']) / $totals['receivable_original']) * 100, 1)
            : 100.0;

        return [
            'selected_season_id' => $selectedSeasonId,
            'totals' => $totals,
            'seasons' => $seasonSummaries,
        ];
    }

    private function resolveCooperativeId(?string $cooperativeId): string
    {
        $coopId = $this->tenantContext->hasTenant()
            ? $this->tenantContext->getCooperativeId()
            : $cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã để truy xuất sổ sách kế toán', 'TENANT_REQUIRED', null, 400);
        }

        return $coopId;
    }
}
