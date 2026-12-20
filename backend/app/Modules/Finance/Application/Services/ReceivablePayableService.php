<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\DTOs\CreateDebtSettlementDTO;
use Modules\Finance\Application\DTOs\CreateReceivablePayableDTO;
use Modules\Finance\Application\DTOs\UpdateReceivablePayableDTO;
use Modules\Finance\Domain\Entities\ReceivablePayable;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\DebtSettlementModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;

class ReceivablePayableService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService,
        private readonly CashTransactionService $cashTransactionService
    ) {}

    public function listDebts(array $filters = [], int $perPage = 15, string $sort = '-created_at'): LengthAwarePaginator
    {
        $query = ReceivablePayableModel::with(['cooperative', 'settlements', 'cropSeason']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['debt_type'])) {
            $query->where('debt_type', $filters['debt_type']);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['crop_season_id'])) {
            $query->where('crop_season_id', $filters['crop_season_id']);
        }

        if (!empty($filters['member_id'])) {
            $query->where('member_id', $filters['member_id']);
        }

        $dateExpr = $this->incurredDateSqlExpression();

        if (!empty($filters['as_of_date'])) {
            $asOfDate = substr((string) $filters['as_of_date'], 0, 10);
            $query->whereRaw("{$dateExpr} <= ?", [$asOfDate]);
        }

        if (!empty($filters['year']) && empty($filters['date_from']) && empty($filters['date_to'])) {
            $year = (int) $filters['year'];
            if ($year >= 2000 && $year <= 2100) {
                $filters['date_from'] = sprintf('%04d-01-01', $year);
                $filters['date_to'] = sprintf('%04d-12-31', $year);
            }
        }

        if (!empty($filters['date_from'])) {
            $query->whereRaw("{$dateExpr} >= ?", [substr((string) $filters['date_from'], 0, 10)]);
        }

        if (!empty($filters['date_to'])) {
            $query->whereRaw("{$dateExpr} <= ?", [substr((string) $filters['date_to'], 0, 10)]);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('debt_code', $likeOp, $search)
                    ->orWhere('counterparty_name', $likeOp, $search);
            });
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['created_at', 'due_date', 'original_amount', 'outstanding_amount', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('created_at', 'desc');
        }

        $paginator = $query->paginate(min(max($perPage, 1), 100));

        if (!empty($filters['as_of_date'])) {
            $asOfDate = substr((string) $filters['as_of_date'], 0, 10);
            $paginator->getCollection()->transform(function (ReceivablePayableModel $debt) use ($asOfDate) {
                $historicalOutstanding = $this->computeOutstandingAsOf($debt, $asOfDate);
                $debt->setAttribute('outstanding_amount', $historicalOutstanding);
                if ($historicalOutstanding <= 0.0) {
                    $debt->setAttribute('status', 'SETTLED');
                } elseif ($historicalOutstanding < (float) $debt->original_amount) {
                    $debt->setAttribute('status', 'PARTIALLY_SETTLED');
                } else {
                    $debt->setAttribute('status', 'OPEN');
                }

                return $debt;
            });
        }

        return $paginator;
    }

    public function getDebtById(string $id): ReceivablePayableModel
    {
        $query = ReceivablePayableModel::with(['cooperative', 'settlements.creator']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $debt = $query->where('id', $id)->first();

        if (!$debt) {
            throw new DomainException('Bản ghi công nợ không tồn tại trong hệ thống', 'DEBT_NOT_FOUND', null, 404);
        }

        return $debt;
    }

    public function createDebt(CreateReceivablePayableDTO $dto): ReceivablePayableModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi tạo công nợ', 'TENANT_REQUIRED', null, 400);
        }

        if (strtoupper((string) $dto->counterpartyType) === 'MEMBER' && !empty($dto->counterpartyId)) {
            $member = MemberModel::withoutTenantScope()->find($dto->counterpartyId);
            if (!$member) {
                throw new DomainException('Xã viên đối tác công nợ không tồn tại trong hệ thống', 'MEMBER_NOT_FOUND', null, 404);
            }
            if ($member->cooperative_id !== $coopId) {
                throw new DomainException('Xã viên đối tác công nợ không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
        }

        $prefix = $dto->debtType === 'RECEIVABLE' ? 'CN-THU' : 'CN-TRA';
        $debtCode = $dto->customDebtCode ?: strtoupper("{$prefix}-".now()->format('Ymd').'-'.Str::random(4));

        $exists = ReceivablePayableModel::where('debt_code', $debtCode)->exists();
        if ($exists) {
            throw new DomainException("Mã công nợ [{$debtCode}] đã tồn tại trong hệ thống", 'DUPLICATE_DEBT_CODE', null, 409);
        }

        $domainEntity = new ReceivablePayable(
            id: (string) Str::uuid(),
            cooperativeId: $coopId,
            debtCode: $debtCode,
            debtType: $dto->debtType,
            counterpartyType: $dto->counterpartyType,
            counterpartyName: $dto->counterpartyName,
            originalAmount: $dto->originalAmount,
            outstandingAmount: $dto->originalAmount,
            dueDate: $dto->dueDate,
            status: 'OPEN',
            counterpartyId: $dto->counterpartyId,
            description: $dto->description
        );

        $debt = ReceivablePayableModel::create([
            'id' => $domainEntity->id,
            'cooperative_id' => $domainEntity->cooperativeId,
            'debt_code' => $domainEntity->debtCode,
            'debt_type' => $domainEntity->debtType,
            'counterparty_type' => $domainEntity->counterpartyType,
            'counterparty_id' => $domainEntity->counterpartyId,
            'counterparty_name' => $domainEntity->counterpartyName,
            'original_amount' => $domainEntity->originalAmount,
            'outstanding_amount' => $domainEntity->outstandingAmount,
            'incurred_date' => now()->toDateString(),
            'due_date' => $domainEntity->dueDate,
            'status' => $domainEntity->status,
            'description' => $domainEntity->description,
        ]);

        $this->auditService->log(
            action: 'RECEIVABLE_PAYABLE_CREATED',
            entityType: 'ReceivablePayable',
            entityId: $debt->id,
            after: $debt->toArray(),
            cooperativeId: $coopId
        );

        return $debt->load('cooperative');
    }

    public function updateDebt(string $id, UpdateReceivablePayableDTO $dto): ReceivablePayableModel
    {
        $debt = $this->getDebtById($id);
        $before = $debt->toArray();

        $updates = [];
        if ($dto->dueDate !== null) {
            $updates['due_date'] = $dto->dueDate;
        }
        if ($dto->description !== null) {
            $updates['description'] = $dto->description;
        }

        if (!empty($updates)) {
            $debt->update($updates);

            $this->auditService->log(
                action: 'RECEIVABLE_PAYABLE_UPDATED',
                entityType: 'ReceivablePayable',
                entityId: $debt->id,
                before: $before,
                after: $debt->toArray(),
                cooperativeId: $debt->cooperative_id
            );
        }

        return $debt->fresh('cooperative');
    }

    public function createSettlement(CreateDebtSettlementDTO $dto): DebtSettlementModel
    {
        return DB::transaction(function () use ($dto) {
            // Lock debt record for update to prevent concurrent over-settlement
            $debtModel = ReceivablePayableModel::withoutTenantScope()->where('id', $dto->debtId)->lockForUpdate()->first();

            if (!$debtModel) {
                throw new DomainException('Bản ghi công nợ không tồn tại', 'DEBT_NOT_FOUND', null, 404);
            }

            if ($this->tenantContext->hasTenant() && $debtModel->cooperative_id !== $this->tenantContext->getCooperativeId()) {
                throw new DomainException('Không có quyền truy cập công nợ này', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }

            $domainDebt = new ReceivablePayable(
                id: $debtModel->id,
                cooperativeId: $debtModel->cooperative_id,
                debtCode: $debtModel->debt_code,
                debtType: $debtModel->debt_type,
                counterpartyType: $debtModel->counterparty_type,
                counterpartyName: $debtModel->counterparty_name,
                originalAmount: (float) $debtModel->original_amount,
                outstandingAmount: (float) $debtModel->outstanding_amount,
                dueDate: $debtModel->due_date ? $debtModel->due_date->format('Y-m-d') : now()->toDateString(),
                status: $debtModel->status,
                counterpartyId: $debtModel->counterparty_id,
                description: $debtModel->description
            );

            $this->accountingPeriodService->assertPostingDateOpen($debtModel->cooperative_id, $dto->settlementDate);

            // Apply settlement domain logic (validates amount <= outstandingAmount)
            $domainDebt->applySettlement($dto->amount);

            $cashTxId = null;

            // Automatically create & post Cash/Bank Transaction for CASH or BANK_TRANSFER
            $methodUpper = strtoupper($dto->paymentMethod);
            if (in_array($methodUpper, ['CASH', 'BANK_TRANSFER'], true)) {
                $txType = $debtModel->debt_type === 'RECEIVABLE' ? 'INCOME' : 'EXPENSE';
                $fundChannel = $methodUpper === 'BANK_TRANSFER' ? 'BANK_112' : 'CASH_111';
                $scope = $debtModel->counterparty_type === 'MEMBER' ? 'INTERNAL_MEMBER' : 'EXTERNAL_NON_MEMBER';

                if ($txType === 'EXPENSE') {
                    DB::table('cooperatives')->where('id', $debtModel->cooperative_id)->lockForUpdate()->first();
                    $breakdown = $this->cashTransactionService->calculateCashBalanceBreakdown($debtModel->cooperative_id);
                    $currentBalance = $fundChannel === 'BANK_112' ? $breakdown['bank_112'] : $breakdown['cash_111'];
                    if ($currentBalance < (float) $dto->amount) {
                        $channelLabel = $fundChannel === 'BANK_112' ? 'tài khoản ngân hàng (TK 112)' : 'quỹ tiền mặt (TK 111)';
                        throw new DomainException(
                            "Số dư {$channelLabel} hiện tại (".number_format($currentBalance, 0, ',', '.').' đ) không đủ để chi trả nợ ('.number_format((float) $dto->amount, 0, ',', '.').' đ)!',
                            'INSUFFICIENT_CASH_BALANCE',
                            null,
                            422
                        );
                    }
                }

                $prefix = $txType === 'INCOME' ? ($methodUpper === 'BANK_TRANSFER' ? 'PT-CK' : 'PT-CT') : ($methodUpper === 'BANK_TRANSFER' ? 'PC-CK' : 'PC-CT');
                $voucherNumber = strtoupper("{$prefix}-".now()->format('Ymd').'-'.Str::random(4));

                $cashTx = CashTransactionModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $debtModel->cooperative_id,
                    'voucher_number' => $voucherNumber,
                    'transaction_type' => $txType,
                    'fund_channel' => $fundChannel,
                    'counterparty_scope' => $scope,
                    'amount' => $dto->amount,
                    'transaction_date' => $dto->settlementDate,
                    'category' => 'THANH_TOAN_CONG_NO',
                    'description' => "Thanh toán cho công nợ [{$debtModel->debt_code}] - Đối tác: {$debtModel->counterparty_name}",
                    'payer_payee' => $debtModel->counterparty_name,
                    'member_id' => $debtModel->counterparty_type === 'MEMBER' ? $debtModel->counterparty_id : null,
                    'status' => 'POSTED', // Instantly posted for immediate balance update
                    'evidence_reference' => ['payment_method' => $methodUpper, 'debt_id' => $debtModel->id],
                    'created_by' => auth()->check() ? auth()->id() : null,
                ]);

                $cashTxId = $cashTx->id;
                $this->journalPostingService->postCashTransaction($cashTx);
            }

            $debtModel->update([
                'outstanding_amount' => $domainDebt->outstandingAmount,
                'status' => $domainDebt->status,
            ]);

            $settlement = DebtSettlementModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $debtModel->cooperative_id,
                'debt_id' => $debtModel->id,
                'settlement_type' => 'MANUAL',
                'settlement_date' => $dto->settlementDate,
                'amount' => $dto->amount,
                'payment_method' => $methodUpper,
                'cash_transaction_id' => $cashTxId,
                'reference_number' => $dto->referenceNumber,
                'note' => $dto->note,
                'status' => 'POSTED',
                'created_by' => auth()->check() ? auth()->id() : null,
                'created_at' => now(),
            ]);

            $this->auditService->log(
                action: 'DEBT_SETTLEMENT_CREATED',
                entityType: 'DebtSettlement',
                entityId: $settlement->id,
                after: $settlement->toArray(),
                cooperativeId: $debtModel->cooperative_id
            );

            return $settlement->load(['debt', 'cashTransaction', 'creator']);
        });
    }

    public function listSettlements(string $debtId): Collection
    {
        $debt = $this->getDebtById($debtId);

        return $debt->settlements;
    }

    public function offsetHarvestDebt(
        string $memberId,
        float $harvestProduceValue,
        float $serviceFeeRate = 0.025,
        ?string $cooperativeId = null,
        ?string $settlementBatchId = null,
        string $fundChannel = 'CASH_111',
        ?string $cropSeasonId = null,
        ?string $seasonName = null,
        bool $strictCashCheck = true
    ): array {
        if ($harvestProduceValue <= 0) {
            throw new DomainException('Giá trị nông sản thu mua phải lớn hơn 0', 'ERR_FINANCE_INVALID_SETTLEMENT', null, 400);
        }

        $serviceFee = round($harvestProduceValue * $serviceFeeRate, 2);
        $remainingAfterFee = max(0.0, round($harvestProduceValue - $serviceFee, 2));
        $coopId = $this->tenantContext->getCooperativeId() ?: $cooperativeId;
        $batchId = $settlementBatchId ?: (string) Str::uuid();
        $postingDate = now()->toDateString();
        $requestedChannel = strtoupper(trim($fundChannel));

        if ($coopId) {
            $member = MemberModel::withoutTenantScope()->find($memberId);
            if (!$member) {
                throw new DomainException('Xã viên đối trừ công nợ không tồn tại trong hệ thống', 'MEMBER_NOT_FOUND', null, 404);
            }
            if ($member->cooperative_id !== $coopId) {
                throw new DomainException('Xã viên đối trừ công nợ không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }

            if (!empty($cropSeasonId)) {
                $season = CropSeasonModel::with(['productionUnit' => fn ($q) => $q->withoutTenantScope()])->find($cropSeasonId);
                if (!$season || $season->productionUnit?->cooperative_id !== $coopId) {
                    throw new DomainException('Mùa vụ đối trừ công nợ không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
                }
            }
        }

        return DB::transaction(function () use ($memberId, $serviceFee, $serviceFeeRate, $remainingAfterFee, $harvestProduceValue, $coopId, $batchId, $postingDate, $requestedChannel, $cropSeasonId, $seasonName, $strictCashCheck) {
            if ($coopId) {
                $this->accountingPeriodService->assertPostingDateOpen($coopId, $postingDate);
            }

            // Lock open and overdue RECEIVABLE debts inside transaction to avoid double-offset race conditions
            $openDebts = ReceivablePayableModel::where(function ($q) use ($memberId) {
                $q->where('counterparty_id', $memberId)->orWhere('member_id', $memberId);
            })
                ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
                ->where('debt_type', 'RECEIVABLE')
                ->whereIn('status', ['OPEN', 'PARTIALLY_SETTLED', 'OVERDUE'])
                ->where('outstanding_amount', '>', 0)
                ->orderBy('due_date', 'asc')
                ->lockForUpdate()
                ->get();

            $totalMemberDebt = (float) $openDebts->sum('outstanding_amount');
            $debtOffset = min($totalMemberDebt, $remainingAfterFee);
            $netPayout = round($remainingAfterFee - $debtOffset, 2);

            $resolvedChannel = $requestedChannel === 'BANK_112' ? 'BANK_112' : 'CASH_111';
            $cashPayoutForGl = 0.0;
            $deferredPayableAmount = 0.0;
            $payableDebtId = null;

            $batchMeta = [
                'settlement_batch_id' => $batchId,
                'crop_season_id' => $cropSeasonId,
                'season_name' => $seasonName,
                'gross_produce_value' => round($harvestProduceValue, 2),
                'service_fee_rate' => $serviceFeeRate,
                'service_fee' => $serviceFee,
                'debt_offset' => round($debtOffset, 2),
                'net_payout' => $netPayout,
                'fund_channel' => $requestedChannel,
            ];

            $payoutCashTxId = null;

            // If netPayout > 0, pay via selected channel or record Member Payable (TK 336) if explicitly deferred
            if ($netPayout > 0 && $coopId) {
                if ($requestedChannel === 'PAYABLE_336') {
                    $member = MemberModel::find($memberId);
                    $memberName = $member?->identity_information['full_name'] ?? $member?->member_code ?? 'Xã viên HTX';
                    $payableDebt = ReceivablePayableModel::create([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $coopId,
                        'debt_code' => strtoupper('CN-TRA-QT-'.now()->format('Ymd').'-'.Str::random(4)),
                        'debt_type' => 'PAYABLE',
                        'counterparty_type' => 'MEMBER',
                        'counterparty_id' => $memberId,
                        'counterparty_name' => $memberName,
                        'member_id' => $memberId,
                        'source_transaction_id' => $batchId,
                        'crop_season_id' => $cropSeasonId,
                        'original_amount' => $netPayout,
                        'outstanding_amount' => $netPayout,
                        'due_date' => now()->addDays(15)->toDateString(),
                        'status' => 'OPEN',
                        'description' => 'Phải trả tiền nông sản quyết toán chờ chi'.($seasonName ? " - {$seasonName}" : ''),
                    ]);
                    $payableDebtId = $payableDebt->id;
                    $deferredPayableAmount = $netPayout;
                } else {
                    if ($strictCashCheck) {
                        DB::table('cooperatives')->where('id', $coopId)->lockForUpdate()->first();
                        $breakdown = $this->cashTransactionService->calculateCashBalanceBreakdown($coopId);
                        $currentChannelBalance = $resolvedChannel === 'BANK_112' ? $breakdown['bank_112'] : $breakdown['cash_111'];
                        if ($currentChannelBalance < $netPayout) {
                            $channelLabel = $resolvedChannel === 'BANK_112' ? 'tài khoản ngân hàng (TK 112)' : 'quỹ tiền mặt (TK 111)';
                            throw new DomainException(
                                "Số dư {$channelLabel} hiện tại (".number_format($currentChannelBalance, 0, ',', '.').' đ) không đủ để chi quyết toán ('.number_format($netPayout, 0, ',', '.').' đ)!',
                                'INSUFFICIENT_CASH_BALANCE',
                                null,
                                422
                            );
                        }
                    }

                    $prefix = $resolvedChannel === 'BANK_112' ? 'PC-QTNH-' : 'PC-QT-';
                    $payoutTx = CashTransactionModel::create([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $coopId,
                        'voucher_number' => strtoupper($prefix.now()->format('Ymd').'-'.Str::random(4)),
                        'transaction_type' => 'EXPENSE',
                        'fund_channel' => $resolvedChannel,
                        'counterparty_scope' => 'INTERNAL_MEMBER',
                        'amount' => $netPayout,
                        'transaction_date' => $postingDate,
                        'category' => 'QUYET_TOAN_MUA_VU',
                        'description' => 'Thực chi thanh toán quyết toán nông sản sau cấn trừ nợ'.($seasonName ? " ({$seasonName})" : ''),
                        'member_id' => $memberId,
                        'status' => 'POSTED',
                        'evidence_reference' => array_merge($batchMeta, ['payout_status' => 'PAID', 'fund_channel' => $resolvedChannel]),
                        'created_by' => auth()->check() ? auth()->id() : null,
                        'approved_by' => auth()->check() ? auth()->id() : null,
                    ]);
                    $payoutCashTxId = $payoutTx->id;
                    $cashPayoutForGl = $netPayout;
                }
            }

            $remainingOffsetToApply = $debtOffset;

            foreach ($openDebts as $debtModel) {
                if ($remainingOffsetToApply <= 0) {
                    break;
                }

                $offsetAmount = min((float) $debtModel->outstanding_amount, $remainingOffsetToApply);
                $newOutstanding = round((float) $debtModel->outstanding_amount - $offsetAmount, 2);
                $newStatus = $newOutstanding <= 0 ? 'SETTLED' : 'PARTIALLY_SETTLED';

                $debtModel->update([
                    'outstanding_amount' => max(0.0, $newOutstanding),
                    'status' => $newStatus,
                ]);

                DebtSettlementModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'debt_id' => $debtModel->id,
                    'settlement_type' => 'HARVEST_OFFSET',
                    'payment_method' => 'HARVEST_OFFSET',
                    'amount' => $offsetAmount,
                    'settlement_date' => $postingDate,
                    'cash_transaction_id' => $payoutCashTxId,
                    'settlement_batch_id' => $batchId,
                    'note' => "Cấn trừ nợ tự động khi quyết toán nông sản ({$harvestProduceValue} VNĐ)",
                    'reference' => $batchMeta,
                    'status' => 'POSTED',
                    'created_by' => auth()->check() ? auth()->id() : null,
                ]);

                $remainingOffsetToApply = round($remainingOffsetToApply - $offsetAmount, 2);
            }

            if ($coopId) {
                $this->journalPostingService->postHarvestSettlement(
                    cooperativeId: $coopId,
                    sourceId: $batchId,
                    memberId: $memberId,
                    postingDate: $postingDate,
                    grossProduceValue: $harvestProduceValue,
                    serviceFee: $serviceFee,
                    debtOffset: $debtOffset,
                    netPayout: $cashPayoutForGl,
                    fundChannel: $resolvedChannel
                );
            }

            $this->auditService->log(
                action: 'HARVEST_SETTLEMENT_PROCESSED',
                entityType: 'Member',
                entityId: $memberId,
                after: array_merge($batchMeta, [
                    'payout_status' => $deferredPayableAmount > 0 ? 'PENDING_PAYOUT' : 'PAID',
                    'fund_channel' => $deferredPayableAmount > 0 ? 'PAYABLE_336' : $resolvedChannel,
                    'payable_debt_id' => $payableDebtId,
                ]),
                cooperativeId: $coopId
            );

            return [
                'settlement_batch_id' => $batchId,
                'member_id' => $memberId,
                'crop_season_id' => $cropSeasonId,
                'season_name' => $seasonName,
                'gross_produce_value' => round($harvestProduceValue, 2),
                'service_fee_rate' => $serviceFeeRate,
                'service_fee' => $serviceFee,
                'total_debt_offset' => round($debtOffset, 2),
                'net_payout' => $netPayout,
                'cash_paid' => $cashPayoutForGl,
                'deferred_payable' => $deferredPayableAmount,
                'payout_status' => $deferredPayableAmount > 0 ? 'PENDING_PAYOUT' : 'PAID',
                'fund_channel' => $deferredPayableAmount > 0 ? 'PAYABLE_336' : $resolvedChannel,
                'payable_debt_id' => $payableDebtId,
                'cash_transaction_id' => $payoutCashTxId,
                'remaining_member_debt' => max(0.0, round($totalMemberDebt - $debtOffset, 2)),
            ];
        });
    }

    public function getDebtSummary(array $filters = []): array
    {
        $query = ReceivablePayableModel::with('settlements');

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['crop_season_id'])) {
            $query->where('crop_season_id', $filters['crop_season_id']);
        }
        if (!empty($filters['member_id'])) {
            $query->where('member_id', $filters['member_id']);
        }
        if (!empty($filters['debt_type'])) {
            $query->where('debt_type', $filters['debt_type']);
        }

        $dateExpr = $this->incurredDateSqlExpression();
        $asOfDate = !empty($filters['as_of_date']) ? substr((string) $filters['as_of_date'], 0, 10) : null;

        if ($asOfDate) {
            $query->whereRaw("{$dateExpr} <= ?", [$asOfDate]);
        } else {
            if (!empty($filters['year']) && empty($filters['date_from']) && empty($filters['date_to'])) {
                $year = (int) $filters['year'];
                if ($year >= 2000 && $year <= 2100) {
                    $filters['date_from'] = sprintf('%04d-01-01', $year);
                    $filters['date_to'] = sprintf('%04d-12-31', $year);
                }
            }
            if (!empty($filters['date_from'])) {
                $query->whereRaw("{$dateExpr} >= ?", [substr((string) $filters['date_from'], 0, 10)]);
            }
            if (!empty($filters['date_to'])) {
                $query->whereRaw("{$dateExpr} <= ?", [substr((string) $filters['date_to'], 0, 10)]);
            }
        }

        if ($asOfDate) {
            // Tại mốc lịch sử as_of_date, cả những khoản đã tất toán SAU ngày đó vẫn còn dư nợ tại ngày as_of_date
            $allDebts = $query->whereNotIn('status', ['CANCELLED', 'WRITTEN_OFF'])->get();
        } else {
            $allDebts = $query->whereNotIn('status', ['PAID', 'SETTLED', 'CANCELLED', 'WRITTEN_OFF'])
                ->where('outstanding_amount', '>', 0)
                ->get();
        }

        $refDate = $asOfDate ? Carbon::parse($asOfDate)->startOfDay() : now()->startOfDay();

        $totalReceivable = 0.0;
        $overdueReceivable = 0.0;
        $totalPayable = 0.0;
        $overduePayable = 0.0;
        $openCount = 0;

        $aging = [
            'current' => 0.0,       // not overdue
            'overdue_1_30' => 0.0,  // 1-30 days overdue
            'overdue_31_60' => 0.0, // 31-60 days overdue
            'overdue_61_90' => 0.0, // 61-90 days overdue
            'overdue_90_plus' => 0.0, // > 90 days overdue
        ];

        foreach ($allDebts as $debt) {
            $amount = $asOfDate
                ? $this->computeOutstandingAsOf($debt, $asOfDate)
                : (float) $debt->outstanding_amount;

            if ($amount <= 0.0) {
                continue;
            }
            $openCount++;

            $dueDate = $debt->due_date ? Carbon::parse($debt->due_date)->startOfDay() : null;
            $isOverdue = $dueDate && $dueDate->lt($refDate);

            if ($debt->debt_type === 'RECEIVABLE') {
                $totalReceivable += $amount;
                if ($isOverdue) {
                    $overdueReceivable += $amount;
                }
            } else {
                $totalPayable += $amount;
                if ($isOverdue) {
                    $overduePayable += $amount;
                }
            }

            if (!$dueDate || $dueDate->gte($refDate)) {
                $aging['current'] += $amount;
            } else {
                $daysOverdue = abs((int) $refDate->diffInDays($dueDate));
                if ($daysOverdue <= 30) {
                    $aging['overdue_1_30'] += $amount;
                } elseif ($daysOverdue <= 60) {
                    $aging['overdue_31_60'] += $amount;
                } elseif ($daysOverdue <= 90) {
                    $aging['overdue_61_90'] += $amount;
                } else {
                    $aging['overdue_90_plus'] += $amount;
                }
            }
        }

        return [
            'as_of_date' => $asOfDate,
            'total_receivable' => round($totalReceivable, 2),
            'overdue_receivable' => round($overdueReceivable, 2),
            'total_payable' => round($totalPayable, 2),
            'overdue_payable' => round($overduePayable, 2),
            'net_debt_position' => round($totalReceivable - $totalPayable, 2),
            'total_open_debts_count' => $openCount,
            'aging_breakdown' => [
                'current' => round($aging['current'], 2),
                'overdue_1_30' => round($aging['overdue_1_30'], 2),
                'overdue_31_60' => round($aging['overdue_31_60'], 2),
                'overdue_61_90' => round($aging['overdue_61_90'], 2),
                'overdue_90_plus' => round($aging['overdue_90_plus'], 2),
            ],
        ];
    }

    private function incurredDateSqlExpression(): string
    {
        return DB::connection()->getDriverName() === 'pgsql'
            ? 'COALESCE(incurred_date, CAST(created_at AS DATE))'
            : 'COALESCE(incurred_date, DATE(created_at))';
    }

    private function computeOutstandingAsOf(ReceivablePayableModel $debt, string $asOfDate): float
    {
        $settledUpTo = (float) $debt->settlements
            ->filter(function ($s) use ($asOfDate) {
                $status = strtoupper((string) ($s->status ?? 'POSTED'));
                if (in_array($status, ['REVERSED', 'CANCELLED'], true)) {
                    return false;
                }
                $sDate = $s->settlement_date ? substr((string) $s->settlement_date, 0, 10) : '';

                return $sDate !== '' && $sDate <= $asOfDate;
            })
            ->sum('amount');

        return round(max(0.0, (float) $debt->original_amount - $settledUpTo), 2);
    }
}
