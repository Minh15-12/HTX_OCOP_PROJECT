<?php

namespace Modules\Inventory\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Finance\Application\Services\AccountingPeriodService;
use Modules\Finance\Application\Services\CashTransactionService;
use Modules\Finance\Application\Services\JournalPostingService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Inventory\Application\DTOs\CreateStockReceiptDTO;
use Modules\Inventory\Domain\Entities\StockReceipt;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;

class StockReceiptService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService,
        private readonly CashTransactionService $cashTransactionService
    ) {}

    public function listReceipts(array $filters = [], int $perPage = 15, string $sort = '-receipt_date'): LengthAwarePaginator
    {
        $query = StockReceiptModel::with(['cooperative', 'creator', 'approver', 'lines.material']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where('receipt_number', $likeOp, $search);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['receipt_date', 'created_at', 'receipt_number', 'total_amount', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('receipt_date', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getReceiptById(string $id): StockReceiptModel
    {
        $query = StockReceiptModel::with(['cooperative', 'creator', 'approver', 'lines.material']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $receipt = $query->where('id', $id)->first();

        if (!$receipt) {
            throw new DomainException('Phiếu nhập kho không tồn tại trong hệ thống', 'STOCK_RECEIPT_NOT_FOUND', null, 404);
        }

        return $receipt;
    }

    public function createReceipt(CreateStockReceiptDTO $dto): StockReceiptModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi tạo phiếu nhập kho', 'TENANT_REQUIRED', null, 400);
        }

        if (empty($dto->lines)) {
            throw new DomainException('Phiếu nhập kho phải chứa ít nhất 1 dòng vật tư', 'EMPTY_RECEIPT_LINES', null, 400);
        }

        $this->accountingPeriodService->assertPostingDateOpen($coopId, $dto->receiptDate);

        $receiptNumber = $dto->customReceiptNumber ?: strtoupper('PNK-'.now()->format('Ymd').'-'.Str::random(4));

        $exists = StockReceiptModel::where('receipt_number', $receiptNumber)->exists();
        if ($exists) {
            throw new DomainException("Mã phiếu nhập kho [{$receiptNumber}] đã tồn tại", 'DUPLICATE_RECEIPT_NUMBER', null, 409);
        }

        return DB::transaction(function () use ($dto, $coopId, $receiptNumber) {
            $totalAmount = 0.0;
            $linesToInsert = [];

            foreach ($dto->lines as $lineDto) {
                if ($lineDto->quantity <= 0) {
                    throw new DomainException('Số lượng nhập phải lớn hơn 0', 'INVALID_LINE_QUANTITY', null, 400);
                }

                $material = MaterialModel::where('cooperative_id', $coopId)
                    ->where('id', $lineDto->materialId)
                    ->first();

                if (!$material) {
                    throw new DomainException("Vật tư [{$lineDto->materialId}] không tồn tại trong HTX", 'MATERIAL_NOT_FOUND', null, 404);
                }

                $lineAmount = $lineDto->quantity * $lineDto->unitPrice;
                $totalAmount += $lineAmount;

                $linesToInsert[] = [
                    'id' => (string) Str::uuid(),
                    'material_id' => $material->id,
                    'quantity' => $lineDto->quantity,
                    'unit_price' => $lineDto->unitPrice,
                    'batch_code' => $lineDto->batchCode,
                    'expiry_date' => $lineDto->expiryDate,
                    'line_amount' => $lineAmount,
                ];
            }

            $receipt = StockReceiptModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coopId,
                'warehouse_id' => $dto->warehouseId,
                'receipt_number' => $receiptNumber,
                'supplier_information' => $dto->supplierInformation,
                'receipt_date' => $dto->receiptDate,
                'status' => 'DRAFT',
                'payment_mode' => $dto->paymentMode ?: 'CREDIT_PAYABLE',
                'total_amount' => $totalAmount,
                'evidence_reference' => $dto->evidenceReference,
                'created_by' => auth()->check() ? auth()->id() : null,
            ]);

            foreach ($linesToInsert as $line) {
                $line['stock_receipt_id'] = $receipt->id;
                StockReceiptLineModel::create($line);
            }

            $this->auditService->log(
                action: 'STOCK_RECEIPT_CREATED',
                entityType: 'StockReceipt',
                entityId: $receipt->id,
                after: $receipt->toArray(),
                cooperativeId: $coopId
            );

            return $receipt->load(['lines.material', 'creator']);
        });
    }

    public function submitReceipt(string $id): StockReceiptModel
    {
        $receipt = $this->getReceiptById($id);

        $domainEntity = new StockReceipt(
            id: $receipt->id,
            cooperativeId: $receipt->cooperative_id,
            receiptNumber: $receipt->receipt_number,
            receiptDate: $receipt->receipt_date->format('Y-m-d'),
            status: $receipt->status
        );

        $domainEntity->submit();
        $receipt->update(['status' => $domainEntity->status]);

        $this->auditService->log(
            action: 'STOCK_RECEIPT_SUBMITTED',
            entityType: 'StockReceipt',
            entityId: $receipt->id,
            after: $receipt->toArray(),
            cooperativeId: $receipt->cooperative_id
        );

        return $receipt->fresh(['lines.material', 'creator']);
    }

    public function approveReceipt(string $id): StockReceiptModel
    {
        $receipt = $this->getReceiptById($id);

        if ($receipt->status === 'APPROVED') {
            return $receipt; // Idempotent approval
        }

        $approverId = auth()->check() ? auth()->id() : null;
        if ($approverId && $receipt->created_by && $approverId === $receipt->created_by) {
            throw new DomainException(
                'Vi phạm nguyên tắc Bất kiêm nhiệm (SoD): Người lập phiếu nhập kho không được tự phê duyệt phiếu của chính mình!',
                'SEPARATION_OF_DUTIES_VIOLATION',
                null,
                403
            );
        }

        $evRef = is_array($receipt->evidence_reference) ? $receipt->evidence_reference : [];
        if (($evRef['kcs_status'] ?? null) === 'REJECTED' || ($evRef['kcs_passed'] ?? null) === false) {
            throw new DomainException(
                'KCS vật tư đầu vào KHÔNG ĐẠT (REJECTED). Không được phép nhập lô hàng kém chất lượng vào kho HTX!',
                'KCS_MATERIAL_INSPECTION_FAILED',
                null,
                422
            );
        }

        $domainEntity = new StockReceipt(
            id: $receipt->id,
            cooperativeId: $receipt->cooperative_id,
            receiptNumber: $receipt->receipt_number,
            receiptDate: $receipt->receipt_date->format('Y-m-d'),
            status: $receipt->status
        );

        $domainEntity->approve($approverId ?: 'SYSTEM');

        return DB::transaction(function () use ($receipt, $domainEntity, $approverId) {
            $lockedReceipt = StockReceiptModel::with('lines')->where('id', $receipt->id)->lockForUpdate()->first();
            if ($lockedReceipt->status === 'APPROVED') {
                return $lockedReceipt->fresh(['lines.material', 'creator', 'approver']);
            }

            $postingDate = $lockedReceipt->receipt_date?->format('Y-m-d') ?? now()->toDateString();
            $this->accountingPeriodService->assertPostingDateOpen($lockedReceipt->cooperative_id, $postingDate);

            foreach ($lockedReceipt->lines as $line) {
                if ($line->expiry_date && Carbon::parse($line->expiry_date)->startOfDay()->isPast()) {
                    throw new DomainException(
                        "KCS đầu vào phát hiện lô vật tư [{$line->batch_code}] đã hết hạn sử dụng ({$line->expiry_date}), từ chối nhập kho!",
                        'KCS_EXPIRED_MATERIAL_REJECTED',
                        null,
                        422
                    );
                }
            }

            $paymentMode = strtoupper((string) ($lockedReceipt->payment_mode ?? 'CREDIT_PAYABLE'));
            $totalAmount = (float) $lockedReceipt->total_amount;
            $supplierInfo = is_array($lockedReceipt->supplier_information) ? $lockedReceipt->supplier_information : [];
            $supplierName = $supplierInfo['name'] ?? $supplierInfo['supplier_name'] ?? 'Nhà cung cấp vật tư';

            if ($totalAmount > 0 && in_array($paymentMode, ['CASH_111', 'BANK_112'], true)) {
                DB::table('cooperatives')->where('id', $lockedReceipt->cooperative_id)->lockForUpdate()->first();
                $breakdown = $this->cashTransactionService->calculateCashBalanceBreakdown($lockedReceipt->cooperative_id);
                $currentBalance = $paymentMode === 'BANK_112' ? $breakdown['bank_112'] : $breakdown['cash_111'];
                if ($currentBalance < $totalAmount) {
                    $channelLabel = $paymentMode === 'BANK_112' ? 'tài khoản ngân hàng (TK 112)' : 'quỹ tiền mặt (TK 111)';
                    throw new DomainException(
                        "Số dư {$channelLabel} hiện tại (".number_format($currentBalance, 0, ',', '.').' đ) không đủ để thanh toán ngay phiếu nhập kho ('.number_format($totalAmount, 0, ',', '.').' đ). Vui lòng chọn hình thức Ghi nợ nhà cung cấp (TK 331)!',
                        'INSUFFICIENT_CASH_BALANCE',
                        null,
                        422
                    );
                }

                CashTransactionModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $lockedReceipt->cooperative_id,
                    'voucher_number' => strtoupper('PC-NK-'.now()->format('Ymd').'-'.Str::random(4)),
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => $paymentMode,
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => $totalAmount,
                    'transaction_date' => $postingDate,
                    'category' => 'MUA_VAT_TU',
                    'description' => "Chi thanh toán ngay nhập kho [{$lockedReceipt->receipt_number}] từ {$supplierName}",
                    'payer_payee' => $supplierName,
                    'status' => 'POSTED',
                    'evidence_reference' => ['stock_receipt_id' => $lockedReceipt->id, 'payment_method' => $paymentMode === 'BANK_112' ? 'BANK_TRANSFER' : 'CASH'],
                    'created_by' => $approverId,
                    'approved_by' => $approverId,
                ]);
            } elseif ($totalAmount > 0) {
                ReceivablePayableModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $lockedReceipt->cooperative_id,
                    'debt_code' => strtoupper('CN-TRA-'.now()->format('Ymd').'-'.Str::random(4)),
                    'debt_type' => 'PAYABLE',
                    'counterparty_type' => 'SUPPLIER',
                    'counterparty_name' => $supplierName,
                    'source_transaction_id' => $lockedReceipt->id,
                    'original_amount' => $totalAmount,
                    'outstanding_amount' => $totalAmount,
                    'due_date' => now()->addDays(30)->toDateString(),
                    'status' => 'OPEN',
                    'description' => "Công nợ phải trả NCC theo Phiếu nhập kho [{$lockedReceipt->receipt_number}]",
                ]);
            }

            $lockedReceipt->update([
                'status' => $domainEntity->status,
                'approved_by' => $approverId,
            ]);

            // Create material batch records with warehouse_id and unit_cost for scoped FEFO & COGS tracking
            foreach ($lockedReceipt->lines as $line) {
                $existsBatch = MaterialBatchModel::where('stock_receipt_line_id', $line->id)->exists();
                if (!$existsBatch) {
                    MaterialBatchModel::create([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $lockedReceipt->cooperative_id,
                        'warehouse_id' => $lockedReceipt->warehouse_id,
                        'material_id' => $line->material_id,
                        'stock_receipt_line_id' => $line->id,
                        'batch_number' => $line->batch_code ?: ('BATCH-'.strtoupper(Str::random(6))),
                        'quantity' => $line->quantity,
                        'initial_quantity' => $line->quantity,
                        'unit_cost' => (float) $line->unit_price,
                        'expired_at' => $line->expiry_date,
                        'status' => 'ACTIVE',
                    ]);
                }
            }

            $this->journalPostingService->postStockReceipt($lockedReceipt, $totalAmount);

            $this->auditService->log(
                action: 'STOCK_RECEIPT_APPROVED',
                entityType: 'StockReceipt',
                entityId: $lockedReceipt->id,
                after: $lockedReceipt->toArray(),
                cooperativeId: $lockedReceipt->cooperative_id
            );

            return $lockedReceipt->fresh(['lines.material', 'creator', 'approver']);
        });
    }
}
