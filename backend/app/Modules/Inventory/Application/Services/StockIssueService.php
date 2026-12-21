<?php

namespace Modules\Inventory\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Support\VietnameseNumberConverter;
use Carbon\Carbon;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\AgrochemicalCatalogService;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonBomModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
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
use Modules\Inventory\Infrastructure\Persistence\Models\StockCountModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueLineModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptModel;
use Modules\Inventory\Infrastructure\Persistence\Models\WarehouseModel;

class StockIssueService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly MaterialService $materialService,
        private readonly AuditService $auditService,
        private readonly AccountingPeriodService $accountingPeriodService,
        private readonly JournalPostingService $journalPostingService,
        private readonly StockPendingNotifier $stockPendingNotifier,
        private readonly AgrochemicalCatalogService $agrochemicalCatalogService
    ) {}

    public function listIssues(array $filters = [], int $perPage = 15, string $sort = '-issue_date'): LengthAwarePaginator
    {
        $query = StockIssueModel::with(['cooperative', 'warehouse', 'member', 'cropSeason', 'creator', 'approver', 'lines.material']);

        if ($this->tenantContext->hasTenant()) {
            $query->where('cooperative_id', $this->tenantContext->getCooperativeId());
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

        if (!empty($filters['warehouse_id'])) {
            $query->where('warehouse_id', $filters['warehouse_id']);
        }

        if (isset($filters['is_credit']) && $filters['is_credit'] !== '' && $filters['is_credit'] !== null) {
            $query->where('is_credit', filter_var($filters['is_credit'], FILTER_VALIDATE_BOOLEAN));
        }

        if (!empty($filters['from_bom']) && filter_var($filters['from_bom'], FILTER_VALIDATE_BOOLEAN)) {
            $query->whereNotNull('crop_season_id');
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where(function ($q) use ($search, $likeOp) {
                $q->where('issue_number', $likeOp, $search)
                    ->orWhere('purpose', $likeOp, $search);
            });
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
        $query = StockIssueModel::with(['cooperative', 'warehouse', 'member', 'cropSeason', 'creator', 'approver', 'lines.material']);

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

        $this->assertForeignKeysBelongToCooperative($coopId, $dto->warehouseId, $dto->memberId, $dto->cropSeasonId);

        $issueModel = DB::transaction(function () use ($dto, $coopId, $issueNumber) {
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

                $issueDateCarbon = Carbon::parse($dto->issueDate);
                $this->assertMaterialAllowedForIssue($material, $issueDateCarbon, $coopId);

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

            $created = $issue->load(['lines.material', 'creator', 'member', 'cropSeason', 'warehouse']);

            return $created;
        });

        // Apply autoSubmit after transaction commit if requested (e.g., from BOM credit flow)
        if ($dto->autoSubmit) {
            return $this->submitIssue($issueModel->id);
        }

        return $issueModel;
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

        $actorId = auth()->check() ? auth()->id() : null;
        $this->stockPendingNotifier->notifyIssueSubmitted($issue, $actorId);

        return $issue->fresh(['lines.material', 'creator', 'member', 'cropSeason', 'warehouse']);
    }

    public function approveIssue(string $id): StockIssueModel
    {
        $issue = $this->getIssueById($id);

        if ($issue->status === 'APPROVED') {
            return $issue; // Idempotent approval
        }

        $approverId = auth()->check() ? auth()->id() : null;

        return DB::transaction(function () use ($issue, $approverId) {
            $lockedIssue = StockIssueModel::with(['lines.material', 'member', 'cropSeason', 'warehouse'])
                ->where('id', $issue->id)
                ->where('cooperative_id', $issue->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedIssue) {
                throw new DomainException('Phiếu xuất kho không tồn tại', 'STOCK_ISSUE_NOT_FOUND', null, 404);
            }
            if ($lockedIssue->status === 'APPROVED') {
                return $lockedIssue;
            }

            if ($approverId && $lockedIssue->created_by && $approverId === $lockedIssue->created_by) {
                throw new DomainException(
                    'Vi phạm nguyên tắc Bất kiêm nhiệm (SoD): Người lập phiếu xuất kho không được tự phê duyệt phiếu của chính mình!',
                    'SEPARATION_OF_DUTIES_VIOLATION',
                    null,
                    403
                );
            }

            $domainEntity = new StockIssue(
                id: $lockedIssue->id,
                cooperativeId: $lockedIssue->cooperative_id,
                issueNumber: $lockedIssue->issue_number,
                issueDate: $lockedIssue->issue_date->format('Y-m-d'),
                status: $lockedIssue->status
            );

            $domainEntity->approve($approverId ?: 'SYSTEM');

            // INV-RULE-005: Block approval while an unapproved StockCount session is open on the cooperative/warehouse
            $hasOpenStockCount = StockCountModel::where('cooperative_id', $lockedIssue->cooperative_id)
                ->whereIn('status', ['DRAFT', 'COMPLETED'])
                ->lockForUpdate()
                ->get()
                ->contains(function (StockCountModel $sc) use ($lockedIssue) {
                    $scopeWarehouseId = is_array($sc->scope) ? ($sc->scope['warehouse_id'] ?? null) : null;

                    return !$scopeWarehouseId || !$lockedIssue->warehouse_id || $scopeWarehouseId === $lockedIssue->warehouse_id;
                });

            if ($hasOpenStockCount) {
                throw new DomainException(
                    'Kho đang có đợt kiểm kê chưa hoàn tất/chốt sổ (INV-RULE-005). Vui lòng phê duyệt hoặc hủy phiếu kiểm kê trước khi xuất kho!',
                    'INV_STOCK_COUNT_LOCKED',
                    null,
                    422
                );
            }

            $postingDate = $lockedIssue->issue_date?->format('Y-m-d') ?? now()->toDateString();
            $this->accountingPeriodService->assertPostingDateOpen($lockedIssue->cooperative_id, $postingDate);

            // Check member eligibility & credit limit under lock when member_id is present
            if ($lockedIssue->member_id) {
                $member = MemberModel::where('cooperative_id', $lockedIssue->cooperative_id)
                    ->where('id', $lockedIssue->member_id)
                    ->lockForUpdate()
                    ->first();

                if (!$member || $member->status !== 'ACTIVE') {
                    throw new DomainException(
                        'Xã viên không tồn tại hoặc không ở trạng thái hoạt động (ACTIVE), bị khóa xuất kho vật tư!',
                        'MEMBER_NOT_ACTIVE_FOR_ISSUE',
                        null,
                        422
                    );
                }

                if ($lockedIssue->is_credit) {
                    $existingCreditDebt = (float) ReceivablePayableModel::where(function ($q) use ($lockedIssue) {
                        $q->where('counterparty_id', $lockedIssue->member_id)
                            ->orWhere('member_id', $lockedIssue->member_id);
                    })
                        ->where('debt_type', 'RECEIVABLE')
                        ->where('outstanding_amount', '>', 0)
                        ->whereNotIn('status', ['PAID', 'SETTLED', 'CANCELLED', 'WRITTEN_OFF'])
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
            }

            // Accumulate total requested quantity per material_id so duplicate lines cannot bypass available stock check
            $requestedTotalsByMaterial = [];
            foreach ($lockedIssue->lines as $line) {
                $requestedTotalsByMaterial[$line->material_id] = ($requestedTotalsByMaterial[$line->material_id] ?? 0.0) + (float) $line->quantity;
            }
            // Sort by material_id before acquiring row locks to prevent deadlocks across concurrent multi-line issues
            ksort($requestedTotalsByMaterial);

            $postingDateCarbon = Carbon::parse($postingDate);
            $lockedMaterials = [];
            foreach ($requestedTotalsByMaterial as $materialId => $totalRequestedQty) {
                $mat = MaterialModel::where('id', $materialId)->lockForUpdate()->first();
                if (!$mat) {
                    throw new DomainException("Vật tư [{$materialId}] không tồn tại trong HTX", 'MATERIAL_NOT_FOUND', null, 404);
                }

                $this->assertMaterialAllowedForIssue($mat, $postingDateCarbon, $lockedIssue->cooperative_id);

                $availableStock = $this->materialService->calculateAvailableStock($materialId);
                if ($availableStock < $totalRequestedQty) {
                    throw new DomainException(
                        "Tồn kho khả dụng của vật tư [{$mat->name} ({$mat->sku})] không đủ để xuất! Khả dụng: {$availableStock} {$mat->unit}, Yêu cầu xuất: {$totalRequestedQty} {$mat->unit}",
                        'INSUFFICIENT_STOCK',
                        null,
                        400
                    );
                }
                $lockedMaterials[$materialId] = $mat;
            }

            $cogsTotal = 0.0;

            // Deduct warehouse-scoped FEFO batches safely under lock (never picking DISPOSED or expired batches)
            foreach ($lockedIssue->lines as $line) {
                $mat = $lockedMaterials[$line->material_id];

                $needed = (float) $line->quantity;
                $batchQuery = MaterialBatchModel::where('material_id', $line->material_id)
                    ->where('cooperative_id', $lockedIssue->cooperative_id)
                    ->where('status', '!=', 'DISPOSED')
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

                $hasBatchesForMaterial = MaterialBatchModel::where('cooperative_id', $lockedIssue->cooperative_id)
                    ->where('material_id', $line->material_id)
                    ->exists();

                if ($needed > 0 && $hasBatchesForMaterial) {
                    throw new DomainException(
                        "Tồn kho khả dụng chưa hết hạn tại kho được chọn của [{$mat->name}] không đủ để xuất ({$line->quantity} {$mat->unit})!",
                        'INSUFFICIENT_STOCK',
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

        return DB::transaction(function () use ($issue, $returnedCount, $proofPhotoUrl) {
            $lockedIssue = StockIssueModel::where('id', $issue->id)
                ->where('cooperative_id', $issue->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedIssue) {
                throw new DomainException('Phiếu xuất kho không tồn tại', 'STOCK_ISSUE_NOT_FOUND', null, 404);
            }
            if ($lockedIssue->status !== 'APPROVED') {
                throw new DomainException('Chỉ có thể ghi nhận thu hồi bao bì cho phiếu xuất kho đã duyệt (APPROVED)', 'INVALID_ISSUE_STATE', null, 422);
            }

            $newReturned = (int) $lockedIssue->empty_bottles_returned + $returnedCount;
            $expected = (int) $lockedIssue->empty_bottles_expected;
            if ($expected > 0 && $newReturned > $expected) {
                throw new DomainException(
                    "Số lượng vỏ bao bì thu hồi ({$newReturned}) vượt quá số lượng cần thu hồi ({$expected}).",
                    'PACKAGING_RETURN_EXCEEDS_EXPECTED',
                    null,
                    422
                );
            }

            $newStatus = ($newReturned >= $expected && $expected > 0)
                ? 'COMPLETED'
                : 'PARTIALLY_RETURNED';

            $lockedIssue->update([
                'empty_bottles_returned' => $newReturned,
                'packaging_returned_status' => $newStatus,
                'packaging_proof_url' => $proofPhotoUrl ?: $lockedIssue->packaging_proof_url,
                'packaging_returned_at' => now(),
                'packaging_returned_by' => auth()->check() ? auth()->id() : null,
            ]);

            $this->auditService->log(
                action: 'PACKAGING_RETURN_RECORDED',
                entityType: 'StockIssue',
                entityId: $lockedIssue->id,
                after: $lockedIssue->toArray(),
                cooperativeId: $lockedIssue->cooperative_id
            );

            return $lockedIssue->fresh(['lines.material', 'creator', 'approver', 'member']);
        });
    }

    public function getVoucher02Data(string $id): array
    {
        $issue = $this->getIssueById($id);
        $coop = $issue->cooperative;
        $member = $issue->member;
        $memberInfo = is_array($member?->identity_information) ? $member->identity_information : [];
        $recipientName = $memberInfo['full_name'] ?? $member?->member_code ?? ($issue->purpose ?: 'Khách hàng / Nội bộ HTX');
        $recipientCode = $member?->member_code ?? null;
        $recipientIdCard = $memberInfo['id_card_number'] ?? $memberInfo['cccd'] ?? null;
        $recipientAddress = $memberInfo['address'] ?? null;

        $lines = $issue->lines->map(function ($line, $index) {
            $mat = $line->material;

            return [
                'stt' => $index + 1,
                'name' => $mat?->name ?? 'Vật tư nông nghiệp',
                'sku' => $mat?->sku ?? 'N/A',
                'account_code' => $mat?->account_code ?: '1521',
                'batch_code' => $line->batch_code ?: 'FEFO-AUTO',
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
                'legal_name' => $coop?->legal_name ?? 'Hợp tác xã',
                'tax_code' => $coop?->tax_code ?? null,
                'address' => $coop?->address ?? null,
            ],
            'recipient' => [
                'full_name' => $recipientName,
                'member_code' => $recipientCode,
                'id_card_number' => $recipientIdCard,
                'address' => $recipientAddress,
            ],
            'purpose' => $issue->purpose ?: ($issue->cropSeason ? "Cấp phát vật tư mùa vụ: {$issue->cropSeason->name}" : 'Xuất kho vật tư nông nghiệp'),
            'export_warehouse' => $issue->warehouse?->name ?? 'Kho vật tư HTX',
            'is_credit' => (bool) $issue->is_credit,
            'issue_type' => $issue->issue_type ?: ($issue->is_credit ? 'CREDIT_ADVANCE' : 'SALE_CASH'),
            'lines' => $lines,
            'total_amount' => (float) $issue->total_amount,
            'total_amount_in_words' => VietnameseNumberConverter::toCurrencyWords((float) $issue->total_amount),
            'packaging_return' => [
                'status' => $issue->packaging_returned_status ?? 'NOT_REQUIRED',
                'expected' => (int) ($issue->empty_bottles_expected ?? 0),
                'returned' => (int) ($issue->empty_bottles_returned ?? 0),
                'proof_url' => $issue->packaging_proof_url,
            ],
            'signers' => [
                'creator' => $issue->creator?->full_name ?? 'Người Lập Phiếu',
                'recipient' => $recipientName,
                'storekeeper' => $issue->approver?->full_name ?? 'Thủ Kho',
                'accountant' => 'Kế Toán Trưởng',
                'director' => 'Giám Đốc Hợp Tác Xã',
            ],
        ];
    }

    public function updateDraftIssue(string $id, CreateStockIssueDTO $dto): StockIssueModel
    {
        $issue = $this->getIssueById($id);
        if ($issue->status !== 'DRAFT') {
            throw new DomainException('Chỉ được chỉnh sửa phiếu xuất kho ở trạng thái DRAFT', 'INVALID_ISSUE_STATE', null, 422);
        }
        if (empty($dto->lines)) {
            throw new DomainException('Phiếu xuất kho phải chứa ít nhất 1 dòng vật tư', 'EMPTY_ISSUE_LINES', null, 400);
        }

        $this->assertForeignKeysBelongToCooperative(
            $issue->cooperative_id,
            $dto->warehouseId ?? $issue->warehouse_id,
            $dto->memberId,
            $dto->cropSeasonId
        );

        return DB::transaction(function () use ($issue, $dto) {
            $lockedIssue = StockIssueModel::where('id', $issue->id)
                ->where('cooperative_id', $issue->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedIssue) {
                throw new DomainException('Phiếu xuất kho không tồn tại', 'STOCK_ISSUE_NOT_FOUND', null, 404);
            }
            if ($lockedIssue->status !== 'DRAFT') {
                throw new DomainException('Chỉ được chỉnh sửa phiếu xuất kho ở trạng thái DRAFT', 'INVALID_ISSUE_STATE', null, 422);
            }

            $before = $lockedIssue->toArray();
            $totalAmount = 0.0;
            $lockedIssue->lines()->delete();

            foreach ($dto->lines as $lineDto) {
                if ($lineDto->quantity <= 0) {
                    throw new DomainException('Số lượng xuất phải lớn hơn 0', 'INVALID_LINE_QUANTITY', null, 400);
                }
                $material = MaterialModel::where('cooperative_id', $lockedIssue->cooperative_id)
                    ->where('id', $lineDto->materialId)
                    ->first();
                if (!$material) {
                    throw new DomainException("Vật tư [{$lineDto->materialId}] không tồn tại trong HTX", 'MATERIAL_NOT_FOUND', null, 404);
                }
                $issueDateCarbon = Carbon::parse($dto->issueDate);
                $this->assertMaterialAllowedForIssue($material, $issueDateCarbon, $lockedIssue->cooperative_id);
                $lineAmount = $lineDto->quantity * $lineDto->unitPrice;
                $totalAmount += $lineAmount;
                StockIssueLineModel::create([
                    'id' => (string) Str::uuid(),
                    'stock_issue_id' => $lockedIssue->id,
                    'material_id' => $material->id,
                    'quantity' => $lineDto->quantity,
                    'unit_price' => $lineDto->unitPrice,
                    'batch_code' => $lineDto->batchCode,
                    'line_amount' => $lineAmount,
                ]);
            }

            $resolvedIssueType = $dto->issueType ?: ($dto->isCredit ? 'CREDIT_ADVANCE' : 'SALE_CASH');
            $resolvedFundChannel = $resolvedIssueType === 'SALE_BANK' ? 'BANK_112' : ($dto->fundChannel ?: 'CASH_111');

            $lockedIssue->update([
                'warehouse_id' => $dto->warehouseId ?? $lockedIssue->warehouse_id,
                'issue_date' => $dto->issueDate,
                'member_id' => $dto->memberId,
                'crop_season_id' => $dto->cropSeasonId,
                'is_credit' => $resolvedIssueType === 'CREDIT_ADVANCE' || $dto->isCredit,
                'issue_type' => $resolvedIssueType,
                'fund_channel' => $resolvedFundChannel,
                'purpose' => $dto->purpose,
                'total_amount' => $totalAmount,
            ]);

            $this->auditService->log(
                action: 'STOCK_ISSUE_UPDATED',
                entityType: 'StockIssue',
                entityId: $lockedIssue->id,
                before: $before,
                after: $lockedIssue->toArray(),
                cooperativeId: $lockedIssue->cooperative_id
            );

            return $lockedIssue->fresh(['lines.material', 'warehouse', 'creator', 'member', 'cropSeason']);
        });
    }

    public function deleteDraftIssue(string $id): void
    {
        $issue = $this->getIssueById($id);
        if ($issue->status !== 'DRAFT') {
            throw new DomainException('Chỉ có thể xóa phiếu xuất kho nháp (DRAFT)', 'INVALID_ISSUE_STATE', null, 422);
        }

        DB::transaction(function () use ($issue) {
            $lockedIssue = StockIssueModel::where('id', $issue->id)
                ->where('cooperative_id', $issue->cooperative_id)
                ->lockForUpdate()
                ->first();
            if (!$lockedIssue) {
                throw new DomainException('Phiếu xuất kho không tồn tại', 'STOCK_ISSUE_NOT_FOUND', null, 404);
            }
            if ($lockedIssue->status !== 'DRAFT') {
                throw new DomainException('Chỉ có thể xóa phiếu xuất kho nháp (DRAFT)', 'INVALID_ISSUE_STATE', null, 422);
            }

            $before = $lockedIssue->toArray();
            $lockedIssue->lines()->delete();
            $lockedIssue->delete();

            $this->auditService->log(
                action: 'STOCK_ISSUE_DELETED',
                entityType: 'StockIssue',
                entityId: $lockedIssue->id,
                before: $before,
                cooperativeId: $lockedIssue->cooperative_id
            );
        });
    }

    public function cancelIssue(string $id): StockIssueModel
    {
        $issue = $this->getIssueById($id);

        return DB::transaction(function () use ($issue) {
            $lockedIssue = StockIssueModel::where('id', $issue->id)
                ->where('cooperative_id', $issue->cooperative_id)
                ->lockForUpdate()
                ->first();

            if (!$lockedIssue) {
                throw new DomainException('Phiếu xuất kho không tồn tại', 'STOCK_ISSUE_NOT_FOUND', null, 404);
            }

            $domainEntity = new StockIssue(
                id: $lockedIssue->id,
                cooperativeId: $lockedIssue->cooperative_id,
                issueNumber: $lockedIssue->issue_number,
                issueDate: $lockedIssue->issue_date->format('Y-m-d'),
                status: $lockedIssue->status
            );
            $domainEntity->cancel();
            $lockedIssue->update(['status' => $domainEntity->status]);

            $this->auditService->log(
                action: 'STOCK_ISSUE_CANCELLED',
                entityType: 'StockIssue',
                entityId: $lockedIssue->id,
                after: $lockedIssue->toArray(),
                cooperativeId: $lockedIssue->cooperative_id
            );

            return $lockedIssue->fresh(['lines.material', 'warehouse', 'creator', 'approver', 'member', 'cropSeason']);
        });
    }

    public function getPendingSummary(): array
    {
        $coopId = $this->tenantContext->hasTenant() ? $this->tenantContext->getCooperativeId() : null;

        $pendingIssuesQuery = StockIssueModel::where('status', 'SUBMITTED');
        $pendingBomIssuesQuery = StockIssueModel::where('status', 'SUBMITTED')->whereNotNull('crop_season_id');
        $pendingCreditIssuesQuery = StockIssueModel::where('status', 'SUBMITTED')->where('is_credit', true);
        $pendingReceiptsQuery = StockReceiptModel::where('status', 'SUBMITTED');
        $openCountsQuery = StockCountModel::whereIn('status', ['DRAFT', 'COMPLETED']);

        if ($coopId) {
            $pendingIssuesQuery->where('cooperative_id', $coopId);
            $pendingBomIssuesQuery->where('cooperative_id', $coopId);
            $pendingCreditIssuesQuery->where('cooperative_id', $coopId);
            $pendingReceiptsQuery->where('cooperative_id', $coopId);
            $openCountsQuery->where('cooperative_id', $coopId);
        }

        $pendingIssuesCount = $pendingIssuesQuery->count();
        $pendingBomIssuesCount = $pendingBomIssuesQuery->count();
        $pendingCreditIssuesCount = $pendingCreditIssuesQuery->count();
        $pendingReceiptsCount = $pendingReceiptsQuery->count();
        $openStockCountsCount = $openCountsQuery->count();

        return [
            'pending_issues_count' => $pendingIssuesCount,
            'pending_bom_issues_count' => $pendingBomIssuesCount,
            'pending_credit_issues_count' => $pendingCreditIssuesCount,
            'pending_receipts_count' => $pendingReceiptsCount,
            'open_stock_counts_count' => $openStockCountsCount,
            'total_pending_actions' => $pendingIssuesCount + $pendingReceiptsCount,
        ];
    }

    private function assertMaterialAllowedForIssue(MaterialModel $material, Carbon $issueDate, string $coopId): void
    {
        if ($material->regulatory_status === 'REGULATORY_RESTRICTED') {
            throw new DomainException(
                "Vật tư [{$material->name}] đã bị đình chỉ xuất kho do chứa hoạt chất cấm lưu hành".($material->restricted_reason ? ": {$material->restricted_reason}" : '.'),
                'ERR_MATERIAL_REGULATORY_RESTRICTED',
                null,
                422
            );
        }

        if ($material->category === 'PESTICIDE' || !empty($material->active_ingredient)) {
            $lookupText = trim(($material->active_ingredient ?? '').' '.$material->name);
            $banned = $this->agrochemicalCatalogService->detectBannedIngredient($lookupText, $issueDate, $coopId);
            if ($banned !== null) {
                throw new DomainException(
                    "Vật tư [{$material->name}] chứa hoạt chất cấm [{$banned['canonical_name']}] theo danh mục hiệu lực ngày {$issueDate->format('Y-m-d')} ({$banned['legal_document_no']}). Khóa xuất kho theo R-AGRO-001!",
                    'ERR_MATERIAL_REGULATORY_RESTRICTED',
                    $banned,
                    422
                );
            }
        }
    }

    private function assertForeignKeysBelongToCooperative(
        string $coopId,
        ?string $warehouseId,
        ?string $memberId,
        ?string $cropSeasonId
    ): void {
        if (!empty($warehouseId)) {
            $warehouse = WarehouseModel::withoutTenantScope()->find($warehouseId);
            if (!$warehouse) {
                throw new DomainException('Kho vật tư không tồn tại trong hệ thống', 'WAREHOUSE_NOT_FOUND', null, 404);
            }
            if ($warehouse->cooperative_id !== $coopId) {
                throw new DomainException('Kho vật tư không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
        }

        if (!empty($memberId)) {
            $member = MemberModel::withoutTenantScope()->find($memberId);
            if (!$member) {
                throw new DomainException('Xã viên nhận vật tư không tồn tại trong hệ thống', 'MEMBER_NOT_FOUND', null, 404);
            }
            if ($member->cooperative_id !== $coopId) {
                throw new DomainException('Xã viên nhận vật tư không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
        }

        if (!empty($cropSeasonId)) {
            $cropSeason = CropSeasonModel::with(['productionUnit' => fn ($q) => $q->withoutTenantScope()])
                ->find($cropSeasonId);
            if (!$cropSeason) {
                throw new DomainException('Mùa vụ liên kết không tồn tại trong hệ thống', 'CROP_SEASON_NOT_FOUND', null, 404);
            }
            if ($cropSeason->productionUnit?->cooperative_id !== $coopId) {
                throw new DomainException('Mùa vụ liên kết không thuộc Hợp tác xã hiện tại', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
            if (in_array($cropSeason->status, ['COMPLETED', 'CANCELLED'], true)) {
                throw new DomainException('Không thể lập phiếu xuất vật tư cho mùa vụ đã kết thúc hoặc đã hủy', 'SEASON_CLOSED', null, 400);
            }
        }
    }
}
