<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Database\Seeders\ChartOfAccountSeeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CapitalContributionModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalLineModel;
use Modules\Finance\Infrastructure\Persistence\Models\SurplusDistributionPlanModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;

class JournalPostingService
{
    public function __construct(
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly AuditService $auditService
    ) {}

    /**
     * Core double-entry posting engine enforcing Debit = Credit (bcmath exactness) and open accounting period.
     *
     * @param  array<int, array{account_code: string, debit_amount: string|int|float, credit_amount: string|int|float, member_id?: ?string, partner_scope?: ?string, material_id?: ?string}>  $lines
     */
    public function postEntry(
        string $cooperativeId,
        string $postingDate,
        string $sourceType,
        ?string $sourceId,
        string $description,
        array $lines,
        ?string $entryNumber = null
    ): JournalEntryModel {
        ChartOfAccountSeeder::ensureDefaultsExist();

        if ($sourceId !== null) {
            $existing = JournalEntryModel::with('lines')
                ->where('cooperative_id', $cooperativeId)
                ->where('source_type', $sourceType)
                ->where('source_id', $sourceId)
                ->first();
            if ($existing) {
                return $existing;
            }
        }

        $cleanLines = [];
        $totalDebit = '0.00';
        $totalCredit = '0.00';

        foreach ($lines as $line) {
            $debit = $this->normalizeMoney($line['debit_amount'] ?? 0);
            $credit = $this->normalizeMoney($line['credit_amount'] ?? 0);

            if ($this->compareMoney($debit, '0.00') === 0 && $this->compareMoney($credit, '0.00') === 0) {
                continue;
            }
            if ($this->compareMoney($debit, '0.00') < 0 || $this->compareMoney($credit, '0.00') < 0) {
                throw new DomainException('Số tiền hạch toán Nợ/Có không được âm', 'NEGATIVE_JOURNAL_AMOUNT', null, 422);
            }
            if ($this->compareMoney($debit, '0.00') > 0 && $this->compareMoney($credit, '0.00') > 0) {
                throw new DomainException('Mỗi dòng định khoản chỉ được ghi Nợ hoặc ghi Có', 'AMBIGUOUS_JOURNAL_LINE', null, 422);
            }

            $totalDebit = $this->addMoney($totalDebit, $debit);
            $totalCredit = $this->addMoney($totalCredit, $credit);

            $cleanLines[] = [
                'account_code' => $line['account_code'],
                'debit_amount' => $debit,
                'credit_amount' => $credit,
                'member_id' => $line['member_id'] ?? null,
                'partner_scope' => $line['partner_scope'] ?? null,
                'material_id' => $line['material_id'] ?? null,
            ];
        }

        if (count($cleanLines) < 2 || $this->compareMoney($totalDebit, '0.00') <= 0) {
            throw new DomainException('Bút toán kép phải có ít nhất 2 dòng Nợ/Có hợp lệ và tổng phát sinh lớn hơn 0', 'EMPTY_JOURNAL_ENTRY', null, 422);
        }

        if ($this->compareMoney($totalDebit, $totalCredit) !== 0) {
            throw new DomainException(
                "Bút toán không cân đối Nợ/Có (Tổng Nợ: {$totalDebit}, Tổng Có: {$totalCredit})",
                'UNBALANCED_JOURNAL_ENTRY',
                ['total_debit' => $totalDebit, 'total_credit' => $totalCredit],
                422
            );
        }

        $period = $this->accountingPeriodService->assertPostingDateOpen($cooperativeId, $postingDate);

        return DB::transaction(function () use ($cooperativeId, $period, $postingDate, $sourceType, $sourceId, $description, $cleanLines, $entryNumber, $totalDebit) {
            $actorId = auth()->check() ? auth()->id() : null;
            $docNumber = $entryNumber ?: strtoupper('JE-'.substr(str_replace('-', '', $postingDate), 0, 8).'-'.Str::random(6));

            $entry = JournalEntryModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $cooperativeId,
                'fiscal_period_id' => $period?->id,
                'entry_number' => $docNumber,
                'posting_date' => substr($postingDate, 0, 10),
                'source_type' => $sourceType,
                'source_id' => $sourceId,
                'description' => $description,
                'status' => 'POSTED',
                'created_by' => $actorId,
                'posted_by' => $actorId,
            ]);

            foreach ($cleanLines as $line) {
                JournalLineModel::create([
                    'id' => (string) Str::uuid(),
                    'journal_entry_id' => $entry->id,
                    'account_code' => $line['account_code'],
                    'debit_amount' => $line['debit_amount'],
                    'credit_amount' => $line['credit_amount'],
                    'member_id' => $line['member_id'],
                    'partner_scope' => $line['partner_scope'],
                    'material_id' => $line['material_id'],
                ]);
            }

            $this->auditService->log(
                action: 'JOURNAL_ENTRY_POSTED',
                entityType: 'JournalEntry',
                entityId: $entry->id,
                after: [
                    'entry_number' => $entry->entry_number,
                    'source_type' => $sourceType,
                    'source_id' => $sourceId,
                    'total_amount' => $totalDebit,
                ],
                cooperativeId: $cooperativeId
            );

            return $entry->load('lines');
        });
    }

    public function postCashTransaction(CashTransactionModel $tx): JournalEntryModel
    {
        $cashAccount = ($tx->fund_channel ?? 'CASH_111') === 'BANK_112' ? '112' : '111';
        $scope = $tx->counterparty_scope ?: ($tx->member_id ? 'INTERNAL_MEMBER' : 'EXTERNAL_NON_MEMBER');
        $amount = $this->normalizeMoney($tx->amount);
        $isIncome = in_array(strtoupper((string) $tx->transaction_type), ['INCOME', 'RECEIPT'], true);
        $category = strtoupper(trim((string) $tx->category));

        if ($isIncome) {
            $creditAccount = match (true) {
                in_array($category, ['CAPITAL_CONTRIBUTION', 'GOP_VON', 'GOP_VON_DIEU_LE', 'THU_GOP_VON'], true) => '411',
                in_array($category, ['THANH_TOAN_CONG_NO', 'THU_NO'], true) => ($scope === 'INTERNAL_MEMBER' ? '136' : '131'),
                default => '511',
            };

            $lines = [
                ['account_code' => $cashAccount, 'debit_amount' => $amount, 'credit_amount' => '0.00', 'member_id' => $tx->member_id, 'partner_scope' => $scope],
                ['account_code' => $creditAccount, 'debit_amount' => '0.00', 'credit_amount' => $amount, 'member_id' => $tx->member_id, 'partner_scope' => $scope],
            ];
        } else {
            $debitAccount = match (true) {
                in_array($category, ['TRA_NO_NCC', 'THANH_TOAN_CONG_NO', 'TRA_NO'], true) => ($scope === 'INTERNAL_MEMBER' ? '336' : '331'),
                in_array($category, ['MUA_VAT_TU', 'CHI_MUA_VAT_TU', 'NHAP_VAT_TU', 'VAT_TU', 'MATERIAL_PURCHASE'], true) => '152',
                in_array($category, ['QUYET_TOAN_MUA_VU'], true) => '336',
                in_array($category, ['PROFIT_DISTRIBUTION', 'CHIA_THANG_DU', 'PHAN_PHOI_THANG_DU'], true) => '421',
                default => '642',
            };

            $lines = [
                ['account_code' => $debitAccount, 'debit_amount' => $amount, 'credit_amount' => '0.00', 'member_id' => $tx->member_id, 'partner_scope' => $scope],
                ['account_code' => $cashAccount, 'debit_amount' => '0.00', 'credit_amount' => $amount, 'member_id' => $tx->member_id, 'partner_scope' => $scope],
            ];
        }

        return $this->postEntry(
            cooperativeId: $tx->cooperative_id,
            postingDate: $tx->transaction_date ? $tx->transaction_date->format('Y-m-d') : now()->toDateString(),
            sourceType: 'CASH_TRANSACTION',
            sourceId: $tx->id,
            description: $tx->description ?: "Hạch toán phiếu [{$tx->voucher_number}]",
            lines: $lines,
            entryNumber: 'JE-'.$tx->voucher_number
        );
    }

    public function reverseCashTransaction(CashTransactionModel $originalTx, CashTransactionModel $reversalTx): ?JournalEntryModel
    {
        $originalEntry = JournalEntryModel::with('lines')
            ->where('cooperative_id', $originalTx->cooperative_id)
            ->where('source_type', 'CASH_TRANSACTION')
            ->where('source_id', $originalTx->id)
            ->first();

        if ($originalEntry && $originalEntry->lines->isNotEmpty()) {
            $reversedLines = [];
            foreach ($originalEntry->lines as $line) {
                $reversedLines[] = [
                    'account_code' => $line->account_code,
                    'debit_amount' => $line->credit_amount,
                    'credit_amount' => $line->debit_amount,
                    'member_id' => $line->member_id,
                    'partner_scope' => $line->partner_scope,
                    'material_id' => $line->material_id,
                ];
            }

            // Keep original entry status as POSTED per TT 71/2024 immutable ledger rules
            // so original + reversing entry net to zero rather than flipping trial balance sign.
            return $this->postEntry(
                cooperativeId: $reversalTx->cooperative_id,
                postingDate: $reversalTx->transaction_date ? $reversalTx->transaction_date->format('Y-m-d') : now()->toDateString(),
                sourceType: 'CASH_TRANSACTION_REVERSAL',
                sourceId: $reversalTx->id,
                description: $reversalTx->description ?: "Bút toán đảo chứng từ {$originalTx->voucher_number}",
                lines: $reversedLines,
                entryNumber: 'JE-'.$reversalTx->voucher_number
            );
        }

        $systemCategories = [
            'CAPITAL_CONTRIBUTION',
            'GOP_VON',
            'THU_GOP_VON',
            'PROFIT_DISTRIBUTION',
            'CHIA_THANG_DU',
            'QUYET_TOAN_MUA_VU',
            'MUA_VAT_TU',
            'BAN_VAT_TU_NONG_NGHIEP',
        ];
        if (in_array(strtoupper((string) $originalTx->category), $systemCategories, true)) {
            return null;
        }

        return $this->postCashTransaction($reversalTx);
    }

    public function postCapitalContribution(CapitalContributionModel $contribution, MemberModel $member, string $fundChannel = 'CASH_111'): JournalEntryModel
    {
        $amount = $this->normalizeMoney($contribution->actual_amount ?: $contribution->amount);
        $isLand = in_array(strtoupper((string) $contribution->contribution_type), ['LAND', 'QUYEN_SU_DUNG_DAT'], true);
        $debitAccount = $isLand ? '213' : ($fundChannel === 'BANK_112' ? '112' : '111');
        $date = $contribution->transaction_date ? $contribution->transaction_date->format('Y-m-d') : now()->toDateString();

        return $this->postEntry(
            cooperativeId: $member->cooperative_id,
            postingDate: $date,
            sourceType: 'CAPITAL_CONTRIBUTION',
            sourceId: $contribution->id,
            description: "Ghi nhận góp vốn điều lệ xã viên [{$member->member_code}]",
            lines: [
                ['account_code' => $debitAccount, 'debit_amount' => $amount, 'credit_amount' => '0.00', 'member_id' => $member->id, 'partner_scope' => 'INTERNAL_MEMBER'],
                ['account_code' => '411', 'debit_amount' => '0.00', 'credit_amount' => $amount, 'member_id' => $member->id, 'partner_scope' => 'INTERNAL_MEMBER'],
            ],
            entryNumber: 'JE-CAP-'.strtoupper(substr(md5($contribution->id), 0, 10))
        );
    }

    public function postStockReceipt(StockReceiptModel $receipt, float $totalCost): ?JournalEntryModel
    {
        $amount = $this->normalizeMoney($totalCost);
        if ($this->compareMoney($amount, '0.00') <= 0) {
            return null;
        }

        $date = $receipt->receipt_date ? $receipt->receipt_date->format('Y-m-d') : now()->toDateString();
        $supplierInfo = is_array($receipt->supplier_information) ? $receipt->supplier_information : [];
        $supplierName = $supplierInfo['name'] ?? $supplierInfo['supplier_name'] ?? 'Nhà cung cấp';
        $paymentMode = strtoupper((string) ($receipt->payment_mode ?? 'CREDIT_PAYABLE'));
        $creditAccount = match ($paymentMode) {
            'CASH_111' => '111',
            'BANK_112' => '112',
            default => '331',
        };

        return $this->postEntry(
            cooperativeId: $receipt->cooperative_id,
            postingDate: $date,
            sourceType: 'STOCK_RECEIPT',
            sourceId: $receipt->id,
            description: "Nhập kho vật tư [{$receipt->receipt_number}] từ {$supplierName} ({$paymentMode})",
            lines: [
                ['account_code' => '152', 'debit_amount' => $amount, 'credit_amount' => '0.00', 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
                ['account_code' => $creditAccount, 'debit_amount' => '0.00', 'credit_amount' => $amount, 'partner_scope' => 'EXTERNAL_NON_MEMBER'],
            ],
            entryNumber: 'JE-NK-'.$receipt->receipt_number
        );
    }

    public function postStockIssue(StockIssueModel $issue, float $cogsTotal, float $receivableTotal): ?JournalEntryModel
    {
        $cogs = $this->normalizeMoney($cogsTotal);
        $issueType = strtoupper((string) ($issue->issue_type ?: ($issue->is_credit ? 'CREDIT_ADVANCE' : 'SALE_CASH')));
        $partnerScope = $issue->member_id ? 'INTERNAL_MEMBER' : 'EXTERNAL_NON_MEMBER';
        $fundChannel = strtoupper((string) ($issue->fund_channel ?? 'CASH_111'));
        $lines = [];

        if ($issueType === 'INTERNAL_USE') {
            if ($this->compareMoney($cogs, '0.00') > 0) {
                $lines[] = ['account_code' => '642', 'debit_amount' => $cogs, 'credit_amount' => '0.00', 'member_id' => $issue->member_id, 'partner_scope' => 'INTERNAL_MEMBER'];
                $lines[] = ['account_code' => '152', 'debit_amount' => '0.00', 'credit_amount' => $cogs, 'member_id' => $issue->member_id, 'partner_scope' => 'INTERNAL_MEMBER'];
            }
        } else {
            if ($this->compareMoney($cogs, '0.00') > 0) {
                $lines[] = ['account_code' => '632', 'debit_amount' => $cogs, 'credit_amount' => '0.00', 'member_id' => $issue->member_id, 'partner_scope' => $partnerScope];
                $lines[] = ['account_code' => '152', 'debit_amount' => '0.00', 'credit_amount' => $cogs, 'member_id' => $issue->member_id, 'partner_scope' => $partnerScope];
            }

            $saleTotal = $receivableTotal > 0 ? $receivableTotal : (float) $issue->total_amount;
            $saleAmount = $this->normalizeMoney($saleTotal);
            if ($this->compareMoney($saleAmount, '0.00') > 0) {
                if ($issueType === 'CREDIT_ADVANCE' || $issue->is_credit) {
                    $receivableAccount = $issue->member_id ? '136' : '131';
                    $lines[] = ['account_code' => $receivableAccount, 'debit_amount' => $saleAmount, 'credit_amount' => '0.00', 'member_id' => $issue->member_id, 'partner_scope' => $partnerScope];
                    $lines[] = ['account_code' => '511', 'debit_amount' => '0.00', 'credit_amount' => $saleAmount, 'member_id' => $issue->member_id, 'partner_scope' => $partnerScope];
                } else {
                    $cashAccount = ($fundChannel === 'BANK_112' || $issueType === 'SALE_BANK') ? '112' : '111';
                    $lines[] = ['account_code' => $cashAccount, 'debit_amount' => $saleAmount, 'credit_amount' => '0.00', 'member_id' => $issue->member_id, 'partner_scope' => $partnerScope];
                    $lines[] = ['account_code' => '511', 'debit_amount' => '0.00', 'credit_amount' => $saleAmount, 'member_id' => $issue->member_id, 'partner_scope' => $partnerScope];
                }
            }
        }

        if (count($lines) < 2) {
            return null;
        }

        $date = $issue->issue_date ? $issue->issue_date->format('Y-m-d') : now()->toDateString();

        return $this->postEntry(
            cooperativeId: $issue->cooperative_id,
            postingDate: $date,
            sourceType: 'STOCK_ISSUE',
            sourceId: $issue->id,
            description: "Xuất kho vật tư [{$issue->issue_number}] ({$issueType})",
            lines: $lines,
            entryNumber: 'JE-XK-'.$issue->issue_number
        );
    }

    public function postStockCountAdjustment(StockCountModel $count, float $shortageValue, float $surplusValue): ?JournalEntryModel
    {
        $shortage = $this->normalizeMoney($shortageValue);
        $surplus = $this->normalizeMoney($surplusValue);
        $lines = [];

        if ($this->compareMoney($shortage, '0.00') > 0) {
            $lines[] = ['account_code' => '138', 'debit_amount' => $shortage, 'credit_amount' => '0.00', 'partner_scope' => 'INTERNAL_MEMBER'];
            $lines[] = ['account_code' => '152', 'debit_amount' => '0.00', 'credit_amount' => $shortage, 'partner_scope' => 'INTERNAL_MEMBER'];
        }

        if ($this->compareMoney($surplus, '0.00') > 0) {
            $lines[] = ['account_code' => '152', 'debit_amount' => $surplus, 'credit_amount' => '0.00', 'partner_scope' => 'INTERNAL_MEMBER'];
            $lines[] = ['account_code' => '338', 'debit_amount' => '0.00', 'credit_amount' => $surplus, 'partner_scope' => 'INTERNAL_MEMBER'];
        }

        if (count($lines) < 2) {
            return null;
        }

        $date = $count->count_date ? $count->count_date->format('Y-m-d') : now()->toDateString();

        return $this->postEntry(
            cooperativeId: $count->cooperative_id,
            postingDate: $date,
            sourceType: 'STOCK_COUNT',
            sourceId: $count->id,
            description: "Điều chỉnh chênh lệch kiểm kê kho [{$count->count_number}]",
            lines: $lines,
            entryNumber: 'JE-KK-'.$count->count_number
        );
    }

    public function postBatchDisposal(MaterialBatchModel $batch, float $disposedValue, string $reason): ?JournalEntryModel
    {
        $amount = $this->normalizeMoney($disposedValue);
        if ($this->compareMoney($amount, '0.00') <= 0) {
            return null;
        }

        return $this->postEntry(
            cooperativeId: $batch->cooperative_id,
            postingDate: now()->toDateString(),
            sourceType: 'MATERIAL_BATCH_DISPOSAL',
            sourceId: $batch->id,
            description: "Tiêu hủy / thanh lý lô vật tư [{$batch->batch_number}] - {$reason}",
            lines: [
                ['account_code' => '632', 'debit_amount' => $amount, 'credit_amount' => '0.00', 'material_id' => $batch->material_id],
                ['account_code' => '152', 'debit_amount' => '0.00', 'credit_amount' => $amount, 'material_id' => $batch->material_id],
            ],
            entryNumber: 'JE-HUY-'.$batch->batch_number
        );
    }

    public function postHarvestSettlement(
        string $cooperativeId,
        string $sourceId,
        string $memberId,
        string $postingDate,
        float $grossProduceValue,
        float $serviceFee,
        float $debtOffset,
        float $netPayout,
        string $fundChannel = 'CASH_111'
    ): ?JournalEntryModel {
        $gross = $this->normalizeMoney($grossProduceValue);
        if ($this->compareMoney($gross, '0.00') <= 0) {
            return null;
        }

        $fee = $this->normalizeMoney($serviceFee);
        $offset = $this->normalizeMoney($debtOffset);
        $payout = $this->normalizeMoney($netPayout);
        $cashAccount = $fundChannel === 'BANK_112' ? '112' : '111';

        $lines = [
            ['account_code' => '156', 'debit_amount' => $gross, 'credit_amount' => '0.00', 'member_id' => $memberId, 'partner_scope' => 'INTERNAL_MEMBER'],
            ['account_code' => '336', 'debit_amount' => '0.00', 'credit_amount' => $gross, 'member_id' => $memberId, 'partner_scope' => 'INTERNAL_MEMBER'],
        ];

        $totalCleared = $this->addMoney($fee, $this->addMoney($offset, $payout));
        if ($this->compareMoney($totalCleared, '0.00') > 0) {
            $lines[] = ['account_code' => '336', 'debit_amount' => $totalCleared, 'credit_amount' => '0.00', 'member_id' => $memberId, 'partner_scope' => 'INTERNAL_MEMBER'];
        }
        if ($this->compareMoney($fee, '0.00') > 0) {
            $lines[] = ['account_code' => '511', 'debit_amount' => '0.00', 'credit_amount' => $fee, 'member_id' => $memberId, 'partner_scope' => 'INTERNAL_MEMBER'];
        }
        if ($this->compareMoney($offset, '0.00') > 0) {
            $lines[] = ['account_code' => '136', 'debit_amount' => '0.00', 'credit_amount' => $offset, 'member_id' => $memberId, 'partner_scope' => 'INTERNAL_MEMBER'];
        }
        if ($this->compareMoney($payout, '0.00') > 0) {
            $lines[] = ['account_code' => $cashAccount, 'debit_amount' => '0.00', 'credit_amount' => $payout, 'member_id' => $memberId, 'partner_scope' => 'INTERNAL_MEMBER'];
        }

        return $this->postEntry(
            cooperativeId: $cooperativeId,
            postingDate: $postingDate,
            sourceType: 'HARVEST_SETTLEMENT',
            sourceId: $sourceId,
            description: 'Quyết toán thu mua nông sản & cấn trừ công nợ xã viên',
            lines: $lines,
            entryNumber: 'JE-QT-'.strtoupper(substr(md5($sourceId), 0, 10))
        );
    }

    public function postSurplusDistribution(
        SurplusDistributionPlanModel $plan,
        float $reserveAmount,
        float $cashPayoutTotal,
        float $reinvestTotal,
        string $fundChannel = 'CASH_111',
        float $welfareFundAmount = 0.0,
        float $debtDeductionTotal = 0.0
    ): ?JournalEntryModel {
        $reserve = $this->normalizeMoney($reserveAmount);
        $welfare = $this->normalizeMoney($welfareFundAmount);
        $debtDeduction = $this->normalizeMoney($debtDeductionTotal);
        $cashPayout = $this->normalizeMoney($cashPayoutTotal);
        $reinvest = $this->normalizeMoney($reinvestTotal);

        $totalAllocated = $this->addMoney(
            $reserve,
            $this->addMoney(
                $welfare,
                $this->addMoney($debtDeduction, $this->addMoney($cashPayout, $reinvest))
            )
        );

        if ($this->compareMoney($totalAllocated, '0.00') <= 0) {
            return null;
        }

        $cashAccount = $fundChannel === 'BANK_112' ? '112' : '111';
        $lines = [
            ['account_code' => '421', 'debit_amount' => $totalAllocated, 'credit_amount' => '0.00', 'partner_scope' => 'INTERNAL_MEMBER'],
        ];

        if ($this->compareMoney($reserve, '0.00') > 0) {
            $lines[] = ['account_code' => '414', 'debit_amount' => '0.00', 'credit_amount' => $reserve, 'partner_scope' => 'INTERNAL_MEMBER'];
        }
        if ($this->compareMoney($welfare, '0.00') > 0) {
            $lines[] = ['account_code' => '338', 'debit_amount' => '0.00', 'credit_amount' => $welfare, 'partner_scope' => 'INTERNAL_MEMBER'];
        }
        if ($this->compareMoney($debtDeduction, '0.00') > 0) {
            $lines[] = ['account_code' => '136', 'debit_amount' => '0.00', 'credit_amount' => $debtDeduction, 'partner_scope' => 'INTERNAL_MEMBER'];
        }
        if ($this->compareMoney($cashPayout, '0.00') > 0) {
            $lines[] = ['account_code' => $cashAccount, 'debit_amount' => '0.00', 'credit_amount' => $cashPayout, 'partner_scope' => 'INTERNAL_MEMBER'];
        }
        if ($this->compareMoney($reinvest, '0.00') > 0) {
            $lines[] = ['account_code' => '411', 'debit_amount' => '0.00', 'credit_amount' => $reinvest, 'partner_scope' => 'INTERNAL_MEMBER'];
        }

        return $this->postEntry(
            cooperativeId: $plan->cooperative_id,
            postingDate: now()->toDateString(),
            sourceType: 'SURPLUS_PLAN',
            sourceId: $plan->id,
            description: "Phân phối thặng dư niên độ {$plan->financial_year} (TT 71/2024)",
            lines: $lines,
            entryNumber: 'JE-TD-'.$plan->financial_year.'-'.strtoupper(substr(md5($plan->id), 0, 8))
        );
    }

    private function normalizeMoney(string|int|float $value): string
    {
        return number_format((float) $value, 2, '.', '');
    }

    private function addMoney(string $a, string $b): string
    {
        if (function_exists('bcadd')) {
            return bcadd($a, $b, 2);
        }

        return number_format(((float) $a) + ((float) $b), 2, '.', '');
    }

    private function compareMoney(string $a, string $b): int
    {
        if (function_exists('bccomp')) {
            return bccomp($a, $b, 2);
        }

        $diff = (float) $a - (float) $b;
        if (abs($diff) < 0.005) {
            return 0;
        }

        return $diff > 0 ? 1 : -1;
    }
}
