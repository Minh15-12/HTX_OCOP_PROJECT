<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Application\DTOs\CreateCashTransactionDTO;
use Modules\Finance\Domain\Entities\CashTransaction;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;

class CashTransactionService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService
    ) {}

    public function listTransactions(array $filters = [], int $perPage = 15, string $sort = '-transaction_date'): LengthAwarePaginator
    {
        $query = CashTransactionModel::with(['cooperative', 'member', 'creator', 'approver']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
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

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where('voucher_number', $likeOp, $search);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['transaction_date', 'created_at', 'voucher_number', 'amount', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('transaction_date', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getTransactionById(string $id): CashTransactionModel
    {
        $query = CashTransactionModel::with(['cooperative', 'member', 'creator', 'approver']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $tx = $query->where('id', $id)->first();

        if (!$tx) {
            throw new DomainException('Giao dịch tiền mặt không tồn tại trong hệ thống', 'CASH_TRANSACTION_NOT_FOUND', null, 404);
        }

        return $tx;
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
        $tx = $this->getTransactionById($id);

        if ($tx->status === 'APPROVED' || $tx->status === 'POSTED') {
            return $tx;
        }

        $this->accountingPeriodService->assertPostingDateOpen(
            $tx->cooperative_id,
            $tx->transaction_date?->format('Y-m-d') ?? now()->toDateString()
        );

        $domainEntity = new CashTransaction(
            id: $tx->id,
            cooperativeId: $tx->cooperative_id,
            voucherNumber: $tx->voucher_number,
            transactionType: $tx->transaction_type,
            amount: (float) $tx->amount,
            transactionDate: $tx->transaction_date->format('Y-m-d'),
            category: $tx->category,
            status: $tx->status
        );

        $approverId = auth()->check() ? auth()->id() : null;
        $domainEntity->approve($approverId ?: 'SYSTEM');

        $tx->update([
            'status' => $domainEntity->status,
            'approved_by' => $approverId,
        ]);

        $this->auditService->log(
            action: 'CASH_TRANSACTION_APPROVED',
            entityType: 'CashTransaction',
            entityId: $tx->id,
            after: $tx->toArray(),
            cooperativeId: $tx->cooperative_id
        );

        return $tx->fresh(['member', 'creator', 'approver']);
    }

    public function postTransaction(string $id): CashTransactionModel
    {
        $tx = $this->getTransactionById($id);

        if ($tx->status === 'POSTED') {
            return $tx; // Idempotent
        }

        $domainEntity = new CashTransaction(
            id: $tx->id,
            cooperativeId: $tx->cooperative_id,
            voucherNumber: $tx->voucher_number,
            transactionType: $tx->transaction_type,
            amount: (float) $tx->amount,
            transactionDate: $tx->transaction_date->format('Y-m-d'),
            category: $tx->category,
            status: $tx->status
        );

        $domainEntity->post();

        return DB::transaction(function () use ($tx, $domainEntity) {
            DB::table('cooperatives')->where('id', $tx->cooperative_id)->lockForUpdate()->first();
            $lockedTx = CashTransactionModel::where('id', $tx->id)->lockForUpdate()->first();
            if ($lockedTx->status === 'POSTED') {
                return $lockedTx->fresh(['member', 'creator', 'approver']);
            }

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

    public function reverseTransaction(string $id, string $reason): CashTransactionModel
    {
        $tx = $this->getTransactionById($id);
        if ($tx->status !== 'POSTED') {
            throw new DomainException('Chỉ phiếu thu/chi đã ghi sổ (POSTED) mới có thể lập bút toán đảo', 'INVALID_TRANSACTION_STATE', null, 422);
        }

        return DB::transaction(function () use ($tx, $reason) {
            DB::table('cooperatives')->where('id', $tx->cooperative_id)->lockForUpdate()->first();
            $lockedTx = CashTransactionModel::where('id', $tx->id)->lockForUpdate()->first();
            if ($lockedTx->status !== 'POSTED') {
                throw new DomainException('Phiếu thu/chi đã được đảo hoặc không ở trạng thái POSTED', 'INVALID_TRANSACTION_STATE', null, 422);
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
