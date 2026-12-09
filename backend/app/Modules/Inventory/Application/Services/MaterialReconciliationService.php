<?php

namespace Modules\Inventory\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\DB;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\MemberPlotAssignmentModel;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Cooperative\Infrastructure\Persistence\Models\MemberModel;
use Modules\Finance\Infrastructure\Persistence\Models\ReceivablePayableModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockIssueModel;
use Modules\Inventory\Infrastructure\Persistence\Models\StockReceiptLineModel;

class MaterialReconciliationService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly UnitConversionService $unitConversionService
    ) {}

    public function reconcileSeasonMaterials(
        string $cropSeasonId,
        ?string $memberId = null,
        bool $includeEvidence = false
    ): array {
        $season = CropSeasonModel::with([
            'productionUnit' => fn ($q) => $q->withoutTenantScope()->with('cooperative'),
        ])->where('id', $cropSeasonId)->first();

        if (!$season) {
            throw new DomainException('Mùa vụ canh tác không tồn tại', 'SEASON_NOT_FOUND', null, 404);
        }

        $seasonCoopId = $season->productionUnit?->cooperative_id;
        if ($this->tenantContext->hasTenant() && $seasonCoopId !== $this->tenantContext->getCooperativeId()) {
            throw new DomainException('Bạn không có quyền đối soát vật tư mùa vụ của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        $coopId = $this->tenantContext->getCooperativeId() ?: $seasonCoopId;

        if ($memberId) {
            $member = MemberModel::where('cooperative_id', $coopId)->where('id', $memberId)->first();
            if (!$member) {
                throw new DomainException('Xã viên không thuộc Hợp tác xã hiện tại', 'MEMBER_NOT_FOUND', null, 404);
            }
        }

        $startDate = $season->start_date ? $season->start_date->format('Y-m-d') : null;
        $endDate = $season->expected_end_date ? $season->expected_end_date->format('Y-m-d') : null;

        // 1. Lấy các Phiếu Xuất Kho APPROVED gắn STRICT theo crop_season_id (tránh gom nhầm vụ trùng ngày)
        $issuesQuery = StockIssueModel::with(['lines.material', 'member', 'warehouse'])
            ->where('cooperative_id', $coopId)
            ->where('status', 'APPROVED')
            ->where('crop_season_id', $cropSeasonId);

        if ($memberId) {
            $issuesQuery->where('member_id', $memberId);
        }

        $issues = $issuesQuery->orderBy('issue_date')->get();

        $summaryMap = [];
        $expectedBottlesTotal = 0;
        $returnedBottlesTotal = 0;

        $initMaterialBucket = function (string $matId, ?MaterialModel $mat) use (&$summaryMap): void {
            if (isset($summaryMap[$matId])) {
                return;
            }
            $summaryMap[$matId] = [
                'material_id' => $matId,
                'name' => $mat?->name ?? 'Vật tư',
                'material_name' => $mat?->name ?? 'Vật tư',
                'sku' => $mat?->sku ?? 'N/A',
                'category' => $mat?->category ?? 'GENERAL',
                'account_code' => $mat?->account_code ?: '1521',
                'unit' => $mat?->unit ?? 'kg',
                'usage_unit' => $mat?->usage_unit ?? ($mat?->unit ?? 'kg'),
                'conversion_factor' => (float) ($mat?->conversion_factor ?? 1.0),
                'unit_price' => (float) ($mat?->safety_information['unit_price'] ?? 0),
                'issued_qty' => 0.0,
                'issued_cost' => 0.0,
                'verified_used_qty' => 0.0,
                'unverified_used_qty' => 0.0,
                'logged_qty' => 0.0,
                'external_purchase_qty' => 0.0,
                'discrepancy' => 0.0,
                'unit_mismatch' => false,
                'unit_mismatch_details' => [],
                'expected_bottles' => 0,
                'returned_bottles' => 0,
                'issue_evidence' => [],
                'log_evidence' => [],
            ];
        };

        foreach ($issues as $issue) {
            $expectedBottlesTotal += (int) ($issue->empty_bottles_expected ?? 0);
            $returnedBottlesTotal += (int) ($issue->empty_bottles_returned ?? 0);

            foreach ($issue->lines as $line) {
                $matId = $line->material_id;
                $mat = $line->material;
                $initMaterialBucket($matId, $mat);

                $lineQty = (float) $line->quantity;
                $lineUnitPrice = (float) ($line->unit_price ?? 0);
                $lineTotal = (float) ($line->total_price ?? ($lineQty * $lineUnitPrice));

                $summaryMap[$matId]['issued_qty'] += $lineQty;
                $summaryMap[$matId]['issued_cost'] += $lineTotal;

                if ($summaryMap[$matId]['unit_price'] <= 0 && $lineUnitPrice > 0) {
                    $summaryMap[$matId]['unit_price'] = $lineUnitPrice;
                }

                if ($mat && $mat->category === 'PESTICIDE') {
                    // Ưu tiên số vỏ khai báo thực tế trên phiếu nếu có, fallback làm tròn lên theo lượng xuất
                    $lineBottles = ((int) ($issue->empty_bottles_expected ?? 0) > 0 && $issue->lines->count() === 1)
                        ? (int) $issue->empty_bottles_expected
                        : (int) ceil($lineQty);
                    $summaryMap[$matId]['expected_bottles'] += $lineBottles;
                    if ($issue->lines->count() === 1) {
                        $summaryMap[$matId]['returned_bottles'] += (int) ($issue->empty_bottles_returned ?? 0);
                    }
                }

                $summaryMap[$matId]['issue_evidence'][] = [
                    'issue_id' => $issue->id,
                    'issue_number' => $issue->issue_number,
                    'issue_date' => $issue->issue_date?->format('Y-m-d'),
                    'issue_type' => $issue->issue_type,
                    'warehouse_name' => $issue->warehouse?->name,
                    'member_id' => $issue->member_id,
                    'member_name' => $issue->member?->identity_information['full_name'] ?? null,
                    'quantity' => round($lineQty, 4),
                    'unit' => $mat?->unit ?? 'kg',
                    'unit_price' => $lineUnitPrice,
                    'total_price' => $lineTotal,
                ];
            }
        }

        // 2. Lấy Nhật ký canh tác thuộc mùa vụ (loại REJECTED, chống đếm trùng giữa 3 nguồn)
        $memberPlotIds = null;
        if ($memberId) {
            $memberPlotIds = MemberPlotAssignmentModel::where('member_id', $memberId)
                ->pluck('plot_id')
                ->unique()
                ->toArray();
        }

        $logsQuery = FarmingLogModel::with([
            'material',
            'items.material',
            'materialUsages.material',
            'plot',
            'performer',
        ])
            ->where('crop_season_id', $cropSeasonId)
            ->where(function ($q) {
                $q->whereNull('status')->orWhereNotIn('status', ['REJECTED', 'VOIDED']);
            });

        if ($memberPlotIds !== null) {
            if (empty($memberPlotIds)) {
                $logsQuery->whereRaw('1 = 0');
            } else {
                $logsQuery->whereIn('plot_id', $memberPlotIds);
            }
        }

        $logs = $logsQuery->orderBy('activity_date')->get();

        // Preload tenant materials để tránh query rời rạc
        $tenantMaterials = MaterialModel::where('cooperative_id', $coopId)->get()->keyBy('id');
        $unverifiedLogsCount = 0;

        $extractEntries = function (FarmingLogModel $log): array {
            // Priority 1: farming_log_items (Tank-mix IPM)
            if ($log->items->isNotEmpty()) {
                return $log->items
                    ->filter(fn ($it) => !empty($it->material_id))
                    ->map(fn ($it) => [
                        'source' => 'farming_log_items',
                        'material_id' => $it->material_id,
                        'material' => $it->material,
                        'raw_qty' => (float) ($it->quantity_applied ?? 0),
                        'raw_unit' => $it->unit,
                        'is_external_purchase' => (bool) ($it->is_external_purchase || $log->is_external_purchase),
                    ])
                    ->values()
                    ->all();
            }

            // Priority 2: material_usages
            if ($log->materialUsages->isNotEmpty()) {
                return $log->materialUsages
                    ->filter(fn ($u) => !empty($u->material_id))
                    ->map(fn ($u) => [
                        'source' => 'material_usages',
                        'material_id' => $u->material_id,
                        'material' => $u->material,
                        'raw_qty' => (float) ($u->quantity ?? 0),
                        'raw_unit' => $u->unit,
                        'is_external_purchase' => (bool) $log->is_external_purchase,
                    ])
                    ->values()
                    ->all();
            }

            // Priority 3: scalar fields trên farming_logs
            if (!empty($log->material_id)) {
                return [[
                    'source' => 'farming_logs',
                    'material_id' => $log->material_id,
                    'material' => $log->material,
                    'raw_qty' => (float) ($log->quantity_applied ?? 0),
                    'raw_unit' => $log->unit,
                    'is_external_purchase' => (bool) $log->is_external_purchase,
                ]];
            }

            return [];
        };

        foreach ($logs as $log) {
            $logStatus = strtoupper($log->status ?? 'SUBMITTED');
            $isVerified = $logStatus === 'VERIFIED';
            if (!$isVerified) {
                $unverifiedLogsCount++;
            }

            foreach ($extractEntries($log) as $entry) {
                $matId = $entry['material_id'];
                /** @var MaterialModel|null $mat */
                $mat = $tenantMaterials->get($matId) ?: $entry['material'];
                if (!$mat || $mat->cooperative_id !== $coopId) {
                    continue;
                }

                $initMaterialBucket($matId, $mat);

                $conversion = $this->unitConversionService->toBaseUnit(
                    $entry['raw_qty'],
                    $entry['raw_unit'],
                    $mat
                );

                $normalizedQty = (float) $conversion['quantity'];

                if ($conversion['unit_mismatch']) {
                    $summaryMap[$matId]['unit_mismatch'] = true;
                    $detail = "Nhật ký ngày {$log->activity_date?->format('Y-m-d')} ghi {$entry['raw_qty']} {$conversion['from_unit']} khác ĐVT kho ({$conversion['to_unit']})";
                    if (!in_array($detail, $summaryMap[$matId]['unit_mismatch_details'], true)) {
                        $summaryMap[$matId]['unit_mismatch_details'][] = $detail;
                    }
                }

                if ($entry['is_external_purchase']) {
                    $summaryMap[$matId]['external_purchase_qty'] += $normalizedQty;
                } else {
                    if ($isVerified) {
                        $summaryMap[$matId]['verified_used_qty'] += $normalizedQty;
                    } else {
                        $summaryMap[$matId]['unverified_used_qty'] += $normalizedQty;
                    }
                    $summaryMap[$matId]['logged_qty'] += $normalizedQty;
                }

                $summaryMap[$matId]['log_evidence'][] = [
                    'log_id' => $log->id,
                    'source_table' => $entry['source'],
                    'activity_date' => $log->activity_date?->format('Y-m-d'),
                    'activity_type' => $log->activity_type,
                    'plot_code' => $log->plot?->plot_code,
                    'performer_name' => $log->performer?->full_name,
                    'status' => $logStatus,
                    'is_external_purchase' => $entry['is_external_purchase'],
                    'raw_quantity' => round($entry['raw_qty'], 4),
                    'raw_unit' => $conversion['from_unit'],
                    'converted_quantity' => round($normalizedQty, 4),
                    'base_unit' => $conversion['to_unit'],
                    'converted' => $conversion['converted'],
                    'unit_mismatch' => $conversion['unit_mismatch'],
                ];
            }
        }

        // Fill unit_price fallback từ receipt gần nhất cho vật tư chưa có giá xuất
        $missingPriceIds = collect($summaryMap)
            ->filter(fn ($item) => $item['unit_price'] <= 0)
            ->keys()
            ->all();

        if (!empty($missingPriceIds)) {
            $latestPrices = StockReceiptLineModel::whereIn('material_id', $missingPriceIds)
                ->where('unit_price', '>', 0)
                ->orderByDesc('created_at')
                ->get()
                ->unique('material_id')
                ->pluck('unit_price', 'material_id');

            foreach ($latestPrices as $mId => $price) {
                if (isset($summaryMap[$mId])) {
                    $summaryMap[$mId]['unit_price'] = (float) $price;
                }
            }
        }

        // 3. Tính toán chênh lệch & tổng hợp
        $reconciledItems = [];
        $totalAdvanceCost = 0.0;
        $balancedCount = 0;
        $alertCount = 0;
        $unitMismatchCount = 0;

        foreach ($summaryMap as $item) {
            $issuedQty = round($item['issued_qty'], 4);
            $verifiedUsed = round($item['verified_used_qty'], 4);
            $unverifiedUsed = round($item['unverified_used_qty'], 4);
            $loggedQty = round($item['logged_qty'], 4);
            $externalQty = round($item['external_purchase_qty'], 4);

            $unitPrice = $issuedQty > 0 && $item['issued_cost'] > 0
                ? round($item['issued_cost'] / $issuedQty, 2)
                : round($item['unit_price'], 2);

            $totalIssuedCost = round($item['issued_cost'] > 0 ? $item['issued_cost'] : ($issuedQty * $unitPrice), 2);
            $actualCost = round($loggedQty * $unitPrice, 2);
            $totalAdvanceCost += $totalIssuedCost;

            $diff = round($issuedQty - $loggedQty, 4);
            $variancePercent = $issuedQty > 0
                ? round((abs($diff) / $issuedQty) * 100, 1)
                : ($loggedQty > 0 ? 100.0 : 0.0);

            if ($item['unit_mismatch']) {
                $unitMismatchCount++;
            }

            if (abs($diff) <= 0.001 && !$item['unit_mismatch']) {
                $status = 'BALANCED';
                $balancedCount++;
                $recommendation = 'Định mức khớp 100% giữa Phiếu xuất kho (Mẫu 02-VT) và Nhật ký canh tác.';
            } elseif ($item['unit_mismatch']) {
                $status = 'OVER_LOGGED';
                $alertCount++;
                $recommendation = 'Cảnh báo lệch đơn vị tính chưa khai báo hệ số quy đổi (conversion_factor).';
            } elseif ($diff > 0) {
                $status = 'UNDER_LOGGED';
                $recommendation = 'Lượng dùng trong nhật ký nhỏ hơn lượng đã xuất — cần kiểm đếm tồn kho tại hộ hoặc bổ sung nhật ký còn thiếu.';
            } else {
                $status = 'OVER_LOGGED';
                $alertCount++;
                $recommendation = 'Ghi dùng vượt lượng xuất kho HTX — kiểm tra vật tư mua ngoài luồng hoặc sai lệch đơn vị đo.';
            }

            $returnedForMat = $item['category'] === 'PESTICIDE'
                ? ($item['returned_bottles'] > 0 ? $item['returned_bottles'] : min($item['expected_bottles'], $returnedBottlesTotal))
                : 0;

            $row = [
                'material_id' => $item['material_id'],
                'name' => $item['name'],
                'material_name' => $item['material_name'],
                'sku' => $item['sku'],
                'category' => $item['category'],
                'account_code' => $item['account_code'],
                'unit' => $item['unit'],
                'usage_unit' => $item['usage_unit'],
                'conversion_factor' => $item['conversion_factor'],
                'unit_price' => $unitPrice,
                'issued_qty' => $issuedQty,
                'total_issued_qty' => $issuedQty,
                'total_issued_cost' => $totalIssuedCost,
                'logged_qty' => $loggedQty,
                'total_used_qty' => $loggedQty,
                'verified_used_qty' => $verifiedUsed,
                'unverified_used_qty' => $unverifiedUsed,
                'external_purchase_qty' => $externalQty,
                'actual_cost' => $actualCost,
                'discrepancy' => $diff,
                'variance_qty' => $diff,
                'variance_percent' => $variancePercent,
                'unit_mismatch' => $item['unit_mismatch'],
                'unit_mismatch_details' => $item['unit_mismatch_details'],
                'expected_bottles' => $item['expected_bottles'],
                'returned_bottles' => $returnedForMat,
                'status' => $status,
                'recommendation' => $recommendation,
                'issues_count' => count($item['issue_evidence']),
                'logs_count' => count($item['log_evidence']),
            ];

            if ($includeEvidence) {
                $row['issue_evidence'] = $item['issue_evidence'];
                $row['log_evidence'] = $item['log_evidence'];
            }

            $reconciledItems[] = $row;
        }

        $bottleReturnRate = $expectedBottlesTotal > 0
            ? round(($returnedBottlesTotal / $expectedBottlesTotal) * 100, 1)
            : 100.0;

        // 4. Dữ liệu tài chính thật từ receivable_payables & harvests
        $receivablesQuery = ReceivablePayableModel::where('cooperative_id', $coopId)
            ->where('crop_season_id', $cropSeasonId)
            ->where('debt_type', 'RECEIVABLE');
        if ($memberId) {
            $receivablesQuery->where('member_id', $memberId);
        }
        $receivables = $receivablesQuery->get();
        $debtOriginal = round((float) $receivables->sum('original_amount'), 2);
        $debtOutstanding = round((float) $receivables->sum('outstanding_amount'), 2);
        $debtSettled = round(max(0.0, $debtOriginal - $debtOutstanding), 2);

        $harvestsQuery = HarvestModel::where('crop_season_id', $cropSeasonId);
        if ($memberPlotIds !== null) {
            if (empty($memberPlotIds)) {
                $harvestsQuery->whereRaw('1 = 0');
            } else {
                $harvestsQuery->whereIn('plot_id', $memberPlotIds);
            }
        }
        $settledRevenue = 0.0;
        foreach ($harvestsQuery->get() as $harvest) {
            $qi = $harvest->quality_information ?? [];
            if (!empty($qi['is_settled']) && isset($qi['settled_gross_value'])) {
                $settledRevenue += (float) $qi['settled_gross_value'];
            }
        }
        $settledRevenue = round($settledRevenue, 2);
        $effectiveAdvanceCost = round($totalAdvanceCost, 2);
        $marginAfterMaterial = round($settledRevenue - $effectiveAdvanceCost, 2);

        return [
            'season' => [
                'id' => $season->id,
                'name' => $season->name,
                'crop' => $season->crop,
                'crop_name' => $season->crop,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'puc_code' => $season->productionUnit?->unit_code,
            ],
            'member_id' => $memberId,
            'reconciliation_date' => now()->format('d/m/Y H:i'),
            'summary' => [
                'total_materials_tracked' => count($reconciledItems),
                'balanced_count' => $balancedCount,
                'alert_count' => $alertCount,
                'unverified_logs_count' => $unverifiedLogsCount,
                'unit_mismatch_count' => $unitMismatchCount,
                'pesticide_bottles_expected' => $expectedBottlesTotal,
                'pesticide_bottles_returned' => $returnedBottlesTotal,
                'bottle_return_rate_percent' => $bottleReturnRate,
                'overall_audit_status' => ($alertCount === 0 && $unitMismatchCount === 0 && $bottleReturnRate >= 90.0)
                    ? 'AUDIT_PASSED'
                    : 'REQUIRES_REVIEW',
            ],
            'financials' => [
                'total_advance_cost' => $effectiveAdvanceCost,
                'settled_revenue' => $settledRevenue,
                'margin_after_material' => $marginAfterMaterial,
                'advance_debt_original' => $debtOriginal,
                'advance_debt_settled' => $debtSettled,
                'advance_debt_outstanding' => $debtOutstanding,
            ],
            'items' => $reconciledItems,
        ];
    }
}
