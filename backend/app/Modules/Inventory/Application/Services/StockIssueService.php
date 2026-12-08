<?php

namespace Modules\Inventory\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonBomModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Application\Services\AccountingPeriodService;
use Modules\Finance\Application\Services\JournalPostingService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Inventory\Application\DTOs\CreateStockIssueDTO;
use Modules\Inventory\Domain\Entities\StockIssue;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialBatchModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MemberToolTrackingModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;

class StockIssueService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly MaterialService $materialService,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService
    ) {}

    public function listIssues(array $filters = [], int $perPage = 15, string $sort = '-issue_date'): LengthAwarePaginator
    {
        $query = StockIssueModel::with(['cooperative', 'member', 'creator', 'approver', 'lines.material']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where('issue_number', $likeOp, $search);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['issue_date', 'created_at', 'issue_number', 'total_amount', 'status'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('issue_date', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getIssueById(string $id): StockIssueModel
    {
        $query = StockIssueModel::with(['cooperative', 'member', 'creator', 'approver', 'lines.material']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
        }

        $issue = $query->where('id', $id)->first();

        if (!$issue) {
            throw new DomainException('Phiếu xuất kho không tồn tại trong hệ thống', 'STOCK_ISSUE_NOT_FOUND', null, 404);
        }

        return $issue;
    }

    public function createIssue(CreateStockIssueDTO $dto): StockIssueModel
    {
        $coopId = $this->tenantContext->getCooperativeId() ?: $dto->cooperativeId;

        if (empty($coopId)) {
            throw new DomainException('Cần xác định Hợp tác xã trước khi tạo phiếu xuất kho', 'TENANT_REQUIRED', null, 400);
        }

        if (empty($dto->lines)) {
            throw new DomainException('Phiếu xuất kho phải chứa ít nhất 1 dòng vật tư', 'EMPTY_ISSUE_LINES', null, 400);
        }

        $issueNumber = $dto->customIssueNumber ?: strtoupper('PXK-'.now()->format('Ymd').'-'.Str::random(4));

        $exists = StockIssueModel::where('issue_number', $issueNumber)->exists();
        if ($exists) {
            throw new DomainException("Mã phiếu xuất kho [{$issueNumber}] đã tồn tại", 'DUPLICATE_ISSUE_NUMBER', null, 409);
        }

        return DB::transaction(function () use ($dto, $coopId, $issueNumber) {
            $totalAmount = 0.0;
            $linesToInsert = [];

            foreach ($dto->lines as $lineDto) {
                if ($lineDto->quantity <= 0) {
                    throw new DomainException('Số lượng xuất phải lớn hơn 0', 'INVALID_LINE_QUANTITY', null, 400);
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
                    'line_amount' => $lineAmount,
                ];
            }

            $resolvedIssueType = $dto->issueType ?: ($dto->isCredit ? 'CREDIT_ADVANCE' : 'SALE_CASH');
            $resolvedFundChannel = $resolvedIssueType === 'SALE_BANK'
                ? 'BANK_112'
                : ($dto->fundChannel ?: 'CASH_111');

            $issue = StockIssueModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coopId,
                'warehouse_id' => $dto->warehouseId,
                'issue_number' => $issueNumber,
                'issue_date' => $dto->issueDate,
                'member_id' => $dto->memberId,
                'crop_season_id' => $dto->cropSeasonId,
                'is_credit' => $resolvedIssueType === 'CREDIT_ADVANCE' || $dto->isCredit,
                'issue_type' => $resolvedIssueType,
                'fund_channel' => $resolvedFundChannel,
                'purpose' => $dto->purpose,
                'status' => 'DRAFT',
                'total_amount' => $totalAmount,
                'created_by' => auth()->check() ? auth()->id() : null,
            ]);

            foreach ($linesToInsert as $line) {
                $line['stock_issue_id'] = $issue->id;
                StockIssueLineModel::create($line);
            }

            $this->auditService->log(
                action: 'STOCK_ISSUE_CREATED',
                entityType: 'StockIssue',
                entityId: $issue->id,
                after: $issue->toArray(),
                cooperativeId: $coopId
            );

            return $issue->load(['lines.material', 'creator', 'member']);
        });
    }

    public function submitIssue(string $id): StockIssueModel
    {
        $issue = $this->getIssueById($id);

        $domainEntity = new StockIssue(
            id: $issue->id,
            cooperativeId: $issue->cooperative_id,
            issueNumber: $issue->issue_number,
            issueDate: $issue->issue_date->format('Y-m-d'),
            status: $issue->status
        );

        $domainEntity->submit();
        $issue->update(['status' => $domainEntity->status]);

        $this->auditService->log(
            action: 'STOCK_ISSUE_SUBMITTED',
            entityType: 'StockIssue',
            entityId: $issue->id,
            after: $issue->toArray(),
            cooperativeId: $issue->cooperative_id
        );

        return $issue->fresh(['lines.material', 'creator', 'member']);
    }

    public function approveIssue(string $id): StockIssueModel
    {
        $issue = $this->getIssueById($id);

        if ($issue->status === 'APPROVED') {
            return $issue; // Idempotent approval
        }

        $domainEntity = new StockIssue(
            id: $issue->id,
            cooperativeId: $issue->cooperative_id,
            issueNumber: $issue->issue_number,
            issueDate: $issue->issue_date->format('Y-m-d'),
            status: $issue->status
        );

        $approverId = auth()->check() ? auth()->id() : null;
        $domainEntity->approve($approverId ?: 'SYSTEM');

        return DB::transaction(function () use ($issue, $domainEntity, $approverId) {
            $lockedIssue = StockIssueModel::with(['lines.material', 'member', 'cropSeason'])->where('id', $issue->id)->lockForUpdate()->first();
            if (!$lockedIssue || $lockedIssue->status === 'APPROVED') {
                return $lockedIssue ?: $issue;
            }

            $postingDate = $lockedIssue->issue_date?->format('Y-m-d') ?? now()->toDateString();
            $this->accountingPeriodService->assertPostingDateOpen($lockedIssue->cooperative_id, $postingDate);

            // Check member credit limit if issued on credit (strictly block when credit_limit <= 0!)
            if ($lockedIssue->is_credit && $lockedIssue->member_id) {
                $member = MemberModel::find($lockedIssue->member_id);
                $existingCreditDebt = (float) ReceivablePayableModel::where(function ($q) use ($lockedIssue) {
                    $q->where('counterparty_id', $lockedIssue->member_id)
                        ->orWhere('member_id', $lockedIssue->member_id);
                })
                    ->where('debt_type', 'RECEIVABLE')
                    ->where('outstanding_amount', '>', 0)
                    ->whereNotIn('status', ['PAID', 'SETTLED', 'CANCELLED'])
                    ->sum('outstanding_amount');

                $newTotal = $existingCreditDebt + (float) $lockedIssue->total_amount;
                $creditLimit = (float) ($member->credit_limit ?? 0);
                if ($newTotal > $creditLimit) {
                    throw new DomainException(
                        "Giá trị xuất nợ [{$lockedIssue->total_amount}] làm tổng nợ [{$newTotal}] vượt quá trần tín dụng [{$creditLimit}] của xã viên",
                        'ERR_MEMBER_CREDIT_LIMIT_EXCEEDED',
                        null,
                        422
                    );
                }
            }

            $cogsTotal = 0.0;

            // Lock materials & warehouse-scoped FEFO batches to prevent concurrent stock depletion
            foreach ($lockedIssue->lines as $line) {
                $mat = MaterialModel::where('id', $line->material_id)->lockForUpdate()->first();

                $availableStock = $this->materialService->calculateAvailableStock($line->material_id);
                if ($availableStock < (float) $line->quantity) {
                    throw new DomainException(
                        "Tồn kho khả dụng của vật tư [{$mat->name} ({$mat->sku})] không đủ để xuất! Khả dụng: {$availableStock} {$mat->unit}, Yêu cầu xuất: {$line->quantity} {$mat->unit}",
                        'INSUFFICIENT_STOCK',
                        null,
                        400
                    );
                }

                $needed = (float) $line->quantity;
                $batchQuery = MaterialBatchModel::where('material_id', $line->material_id)
                    ->where('cooperative_id', $lockedIssue->cooperative_id)
                    ->where('quantity', '>', 0)
                    ->when($lockedIssue->warehouse_id, function ($q) use ($lockedIssue) {
                        $q->where(function ($sub) use ($lockedIssue) {
                            $sub->where('warehouse_id', $lockedIssue->warehouse_id)
                                ->orWhereNull('warehouse_id');
                        });
                    });

                if (!empty($line->batch_code)) {
                    $batchQuery->where('batch_number', $line->batch_code);
                } else {
                    $batchQuery->orderByRaw('expired_at ASC NULLS LAST')
                        ->orderBy('created_at', 'asc');
                }

                $batches = $batchQuery->lockForUpdate()->get();
                $lineDeductedCost = 0.0;
                $sawExpiredBatch = false;

                foreach ($batches as $batch) {
                    if ($needed <= 0) {
                        break;
                    }

                    $isExpired = $batch->expired_at && Carbon::parse($batch->expired_at)->isPast();
                    if ($isExpired) {
                        if (!empty($line->batch_code)) {
                            throw new DomainException(
                                "Lô vật tư [{$batch->batch_number}] của [{$mat->name}] đã hết hạn vào ngày ".Carbon::parse($batch->expired_at)->format('d/m/Y').', bị khóa xuất kho theo quy chuẩn an toàn VietGAP!',
                                'MATERIAL_BATCH_EXPIRED',
                                null,
                                400
                            );
                        }
                        // FEFO auto-pick skips expired batches and picks valid batches instead
                        $sawExpiredBatch = true;
                        continue;
                    }

                    $deduct = min((float) $batch->quantity, $needed);
                    $batch->decrement('quantity', $deduct);
                    $needed -= $deduct;
                    $unitCost = (float) ($batch->unit_cost > 0 ? $batch->unit_cost : $line->unit_price);
                    $lineDeductedCost += $deduct * $unitCost;
                }

                if ($needed > 0 && $sawExpiredBatch) {
                    throw new DomainException(
                        "Tồn kho khả dụng chưa hết hạn của [{$mat->name}] không đủ để xuất theo quy chuẩn an toàn VietGAP (các lô còn lại đã hết hạn)!",
                        'MATERIAL_BATCH_EXPIRED',
                        null,
                        400
                    );
                }

                if ($batches->isEmpty()) {
                    $lineDeductedCost = (float) $line->quantity * (float) $line->unit_price;
                } elseif ($needed > 0) {
                    $lineDeductedCost += $needed * (float) $line->unit_price;
                }

                $cogsTotal += $lineDeductedCost;

                // Auto-create off-balance Account 005 record if issuing durable tools
                if ($mat->is_durable_tool && $lockedIssue->member_id) {
                    MemberToolTrackingModel::create([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $lockedIssue->cooperative_id,
                        'member_id' => $lockedIssue->member_id,
                        'material_id' => $mat->id,
                        'serial_number' => $line->batch_code ?: ('TOOL-'.strtoupper(Str::random(6))),
                        'quantity' => (int) $line->quantity,
                        'status' => 'IN_USE',
                        'assigned_date' => $lockedIssue->issue_date,
                        'note' => "Cấp phát theo Phiếu xuất {$lockedIssue->issue_number}",
                        'created_by' => $approverId,
                    ]);
                }

                // Sync CropSeasonBomModel issued_quantity for season supply-demand tracking
                if (!empty($lockedIssue->crop_season_id)) {
                    $bom = CropSeasonBomModel::where('crop_season_id', $lockedIssue->crop_season_id)
                        ->where('material_id', $line->material_id)
                        ->lockForUpdate()
                        ->first();
                    if ($bom) {
                        $bom->increment('issued_quantity', (float) $line->quantity);
                    }
                }
            }

            // Check if issue contains pesticides to set up packaging return
            $expectedBottles = 0;
            foreach ($lockedIssue->lines as $line) {
                if ($line->material && $line->material->category === 'PESTICIDE') {
                    $expectedBottles += (int) ceil((float) $line->quantity);
                }
            }

            $updateData = [
                'status' => $domainEntity->status,
                'approved_by' => $approverId,
            ];

            if ($expectedBottles > 0) {
                $updateData['empty_bottles_expected'] = $expectedBottles;
                $updateData['packaging_returned_status'] = 'PENDING_RETURN';
            }

            $lockedIssue->update($updateData);

            $issueType = strtoupper((string) ($lockedIssue->issue_type ?: ($lockedIssue->is_credit ? 'CREDIT_ADVANCE' : 'SALE_CASH')));
            $fundChannel = $issueType === 'SALE_BANK'
                ? 'BANK_112'
                : (strtoupper((string) ($lockedIssue->fund_channel ?? 'CASH_111')) === 'BANK_112' ? 'BANK_112' : 'CASH_111');
            $totalSaleAmount = (float) $lockedIssue->total_amount;

            // Auto-create Receivable Debt when issued on credit (member or external customer)
            if (($issueType === 'CREDIT_ADVANCE' || $lockedIssue->is_credit) && $totalSaleAmount > 0) {
                $member = $lockedIssue->member;
                $counterpartyType = $lockedIssue->member_id ? 'MEMBER' : 'CUSTOMER';
                $counterpartyName = $lockedIssue->member_id
                    ? ($member?->identity_information['full_name'] ?? $member?->member_code ?? 'Xã viên HTX')
                    : ($lockedIssue->purpose ?: 'Khách hàng mua vật tư công nợ');
                $debtCode = strtoupper('CN-THU-'.now()->format('Ymd').'-'.Str::random(4));

                ReceivablePayableModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $lockedIssue->cooperative_id,
                    'debt_code' => $debtCode,
                    'debt_type' => 'RECEIVABLE',
                    'counterparty_type' => $counterpartyType,
                    'counterparty_id' => $lockedIssue->member_id,
                    'counterparty_name' => $counterpartyName,
                    'member_id' => $lockedIssue->member_id,
                    'source_transaction_id' => $lockedIssue->id,
                    'crop_season_id' => $lockedIssue->crop_season_id,
                    'original_amount' => $totalSaleAmount,
                    'outstanding_amount' => $totalSaleAmount,
                    'due_date' => now()->addDays(90)->toDateString(),
                    'status' => 'OPEN',
                    'description' => "Nợ vật tư trả chậm theo Phiếu xuất [{$lockedIssue->issue_number}]".($lockedIssue->cropSeason ? " - Vụ: {$lockedIssue->cropSeason->name}" : ''),
                ]);
            } elseif (in_array($issueType, ['SALE_CASH', 'SALE_BANK'], true) && $totalSaleAmount > 0) {
                // Auto-record Cash/Bank Transaction (Income) when sold immediately
                $prefix = $fundChannel === 'BANK_112' ? 'PT-XKNH-' : 'PT-XK-';
                $voucherNumber = strtoupper($prefix.now()->format('Ymd').'-'.Str::random(4));
                CashTransactionModel::create([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $lockedIssue->cooperative_id,
                    'voucher_number' => $voucherNumber,
                    'transaction_type' => 'INCOME',
                    'fund_channel' => $fundChannel,
                    'counterparty_scope' => $lockedIssue->member_id ? 'INTERNAL_MEMBER' : 'EXTERNAL_NON_MEMBER',
                    'amount' => $totalSaleAmount,
                    'transaction_date' => $postingDate,
                    'category' => 'BAN_VAT_TU_NONG_NGHIEP',
                    'description' => "Thu tiền bán vật tư nông nghiệp theo Phiếu xuất kho [{$lockedIssue->issue_number}]",
                    'payer_payee' => $lockedIssue->member?->identity_information['full_name'] ?? $lockedIssue->member?->member_code ?? 'Xã viên/Khách hàng mua vật tư',
                    'member_id' => $lockedIssue->member_id,
                    'status' => 'POSTED',
                    'evidence_reference' => ['stock_issue_id' => $lockedIssue->id, 'payment_method' => $fundChannel === 'BANK_112' ? 'BANK_TRANSFER' : 'CASH'],
                    'created_by' => $approverId,
                    'approved_by' => $approverId,
                ]);
            }

            $this->journalPostingService->postStockIssue(
                issue: $lockedIssue,
                cogsTotal: round($cogsTotal, 2),
                receivableTotal: $issueType === 'INTERNAL_USE' ? 0.0 : $totalSaleAmount
            );

            $this->auditService->log(
                action: 'STOCK_ISSUE_APPROVED',
                entityType: 'StockIssue',
                entityId: $lockedIssue->id,
                after: $lockedIssue->toArray(),
                cooperativeId: $lockedIssue->cooperative_id
            );

            return $lockedIssue->fresh(['lines.material', 'creator', 'approver', 'member', 'cropSeason']);
        });
    }

    public function recordPackagingReturn(string $id, int $returnedCount, ?string $proofPhotoUrl = null): StockIssueModel
    {
        $issue = $this->getIssueById($id);

        if ($returnedCount <= 0) {
            throw new DomainException('Số lượng vỏ bao bì thu hồi phải lớn hơn 0', 'INVALID_RETURN_QUANTITY', null, 400);
        }

        $newReturned = (int) $issue->empty_bottles_returned + $returnedCount;
        $expected = (int) $issue->empty_bottles_expected;

        $newStatus = ($newReturned >= $expected && $expected > 0)
            ? 'COMPLETED'
            : 'PARTIALLY_RETURNED';

        $issue->update([
            'empty_bottles_returned' => $newReturned,
            'packaging_returned_status' => $newStatus,
            'packaging_proof_url' => $proofPhotoUrl ?: $issue->packaging_proof_url,
            'packaging_returned_at' => now(),
            'packaging_returned_by' => auth()->check() ? auth()->id() : null,
        ]);

        $this->auditService->log(
            action: 'PACKAGING_RETURN_RECORDED',
            entityType: 'StockIssue',
            entityId: $issue->id,
            after: $issue->toArray(),
            cooperativeId: $issue->cooperative_id
        );

        return $issue->fresh(['lines.material', 'creator', 'approver', 'member']);
    }

    public function getVoucher02Data(string $id): array
    {
        $issue = $this->getIssueById($id);
        $coop = $issue->cooperative;
        $member = $issue->member;

        $lines = $issue->lines->map(function ($line, $index) {
            $mat = $line->material;

            return [
                'stt' => $index + 1,
                'name' => $mat?->name ?? 'Vật tư nông nghiệp',
                'sku' => $mat?->sku ?? 'N/A',
                'account_code' => $mat?->account_code ?: '1521',
                'batch_code' => $line->batch_code ?: 'LOT-DEFAULT',
                'unit' => $mat?->unit ?? 'đơn vị',
                'quantity_requested' => (float) $line->quantity,
                'quantity_issued' => (float) $line->quantity,
                'unit_price' => (float) $line->unit_price,
                'line_amount' => (float) $line->line_amount,
            ];
        });

        return [
            'voucher_title' => 'PHIẾU XUẤT KHO KIÊM SỔ CHIA VẬT TƯ TẬP TRUNG',
            'standard_code' => 'Mẫu số 02 - VT (Ban hành theo Thông tư số 71/2024/TT-BTC ngày 07/10/2024 của Bộ Tài chính)',
            'issue_number' => $issue->issue_number,
            'issue_date' => $issue->issue_date?->format('d/m/Y'),
            'cooperative' => [
                'legal_name' => $coop?->legal_name ?? 'HỢP TÁC XÃ NÔNG NGHIỆP TÂN TIẾN',
                'tax_code' => $coop?->tax_code ?? '5801234567',
                'address' => $coop?->address ?? 'Thành phố Đà Lạt, Tỉnh Lâm Đồng',
            ],
            'recipient' => [
                'full_name' => $member?->full_name ?? 'Hộ Xã viên Nguyễn Văn Nông',
                'member_code' => $member?->member_code ?? 'XV-001',
                'id_card_number' => $member?->id_card_number ?? '068075001234',
                'address' => $member?->address ?? 'Vùng trồng Chuyên canh Sweet Palermo',
            ],
            'purpose' => $issue->purpose ?: 'Cấp phát vật tư phục vụ chăm sóc vụ mùa VietGAP',
            'export_warehouse' => 'Kho Vật tư Trung tâm HTX (Hub Store)',
            'is_credit' => (bool) $issue->is_credit,
            'lines' => $lines,
            'total_amount' => (float) $issue->total_amount,
            'total_amount_in_words' => number_format((float) $issue->total_amount, 0, ',', '.').' đồng chẵn',
            'packaging_return' => [
                'status' => $issue->packaging_returned_status ?? 'NOT_REQUIRED',
                'expected' => (int) ($issue->empty_bottles_expected ?? 0),
                'returned' => (int) ($issue->empty_bottles_returned ?? 0),
                'proof_url' => $issue->packaging_proof_url,
            ],
            'signers' => [
                'creator' => $issue->creator?->full_name ?? 'Người Lập Phiếu',
                'recipient' => $member?->full_name ?? 'Hộ Xã Viên Nhận Hàng',
                'storekeeper' => 'Thủ Kho Trung Tâm',
                'accountant' => 'Kế Toán Trưởng',
                'director' => 'Giám Đốc Hợp Tác Xã',
            ],
        ];
    }
}
