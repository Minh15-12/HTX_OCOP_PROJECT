<?php

namespace Modules\Report\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;

class DashboardReportService
{
    public function getDashboardSummary(?string $cooperativeId = null): array
    {
        $tenantContext = app(TenantContext::class);
        $user = auth()->user();
        if ($tenantContext->hasTenant()) {
            $scopedCoopId = $tenantContext->getCooperativeId();
            if ($cooperativeId && $cooperativeId !== $scopedCoopId) {
                throw new DomainException('Bạn không có quyền truy cập báo cáo của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
            $coopId = $scopedCoopId;
        } else {
            $coopId = $cooperativeId ?: ($user ? $user->cooperative_id : null);
        }

        // Members stats
        $membersQuery = DB::table('members');
        $capitalQuery = DB::table('capital_contributions');
        $productsQuery = DB::table('products');
        $applicationsQuery = DB::table('ocop_applications');
        $cashQuery = DB::table('cash_transactions');
        $debtsQuery = DB::table('receivable_payables');
        $materialsQuery = DB::table('materials');
        $warehousesQuery = DB::table('warehouses');

        if ($coopId) {
            $membersQuery->where('cooperative_id', $coopId);
            $capitalQuery->whereIn('member_id', function ($q) use ($coopId) {
                $q->select('id')->from('members')->where('cooperative_id', $coopId);
            });
            $productsQuery->where('cooperative_id', $coopId);
            $applicationsQuery->where('cooperative_id', $coopId);
            $cashQuery->where('cooperative_id', $coopId);
            $debtsQuery->where('cooperative_id', $coopId);
            $materialsQuery->where('cooperative_id', $coopId);
            $warehousesQuery->where('cooperative_id', $coopId);
        }

        $totalMembers = (clone $membersQuery)->count();
        $activeMembers = (clone $membersQuery)->where('status', 'ACTIVE')->count();
        $pendingMembers = (clone $membersQuery)->whereIn('status', ['DRAFT', 'PROSPECTIVE', 'PENDING'])->count();
        $totalCapital = (float) $capitalQuery->whereIn('status', ['COMPLETED', 'PAID', 'APPROVED'])->sum('amount');
        $totalProducts = $productsQuery->count();
        $totalApplications = $applicationsQuery->count();

        // Application status breakdown
        $applicationStatuses = (clone $applicationsQuery)
            ->select('status', DB::raw('count(*) as count'))
            ->groupBy('status')
            ->pluck('count', 'status')
            ->toArray();

        // Finance metrics (exclude REVERSED originals and their REV counter-entries)
        $activeCashQuery = (clone $cashQuery)->where('status', 'POSTED')->whereNull('reversal_of_id');
        $totalIncome = (float) (clone $activeCashQuery)->whereIn('transaction_type', ['INCOME', 'RECEIPT'])->sum('amount');
        $totalExpense = (float) (clone $activeCashQuery)->whereIn('transaction_type', ['EXPENSE', 'PAYMENT'])->sum('amount');
        $cashBalance = $totalIncome - $totalExpense;
        $pendingReceivablesQuery = (clone $debtsQuery)->where('debt_type', 'RECEIVABLE')->whereNotIn('status', ['SETTLED', 'CANCELLED', 'PAID']);
        $totalReceivables = (float) (clone $pendingReceivablesQuery)->sum('outstanding_amount');
        $pendingReceivablesCount = (clone $pendingReceivablesQuery)->count();
        $totalPayables = (float) (clone $debtsQuery)->where('debt_type', 'PAYABLE')->whereNotIn('status', ['SETTLED', 'CANCELLED', 'PAID'])->sum('outstanding_amount');
        $monthlyRevenue = (float) (clone $activeCashQuery)
            ->whereIn('transaction_type', ['INCOME', 'RECEIPT'])
            ->whereBetween('transaction_date', [now()->startOfMonth()->toDateString(), now()->endOfMonth()->toDateString()])
            ->sum('amount');

        // Agriculture summary
        $plotsQuery = DB::table('farm_plots');
        $seasonsQuery = DB::table('crop_seasons');
        $harvestsQuery = DB::table('harvests');

        if ($coopId) {
            $plotsQuery->join('production_units', 'farm_plots.production_unit_id', '=', 'production_units.id')
                ->where('production_units.cooperative_id', $coopId);
            $seasonsQuery->join('production_units', 'crop_seasons.production_unit_id', '=', 'production_units.id')
                ->where('production_units.cooperative_id', $coopId);
            $harvestsQuery->join('crop_seasons', 'harvests.crop_season_id', '=', 'crop_seasons.id')
                ->join('production_units', 'crop_seasons.production_unit_id', '=', 'production_units.id')
                ->where('production_units.cooperative_id', $coopId);
        }

        $totalPlotAreaHa = (float) $plotsQuery->sum('farm_plots.area');
        $totalPlots = $plotsQuery->count();
        $activeSeasons = (clone $seasonsQuery)->where('crop_seasons.status', 'ACTIVE')->count();
        $activeSeasonName = (clone $seasonsQuery)
            ->where('crop_seasons.status', 'ACTIVE')
            ->orderByDesc('crop_seasons.start_date')
            ->value('crop_seasons.name')
            ?? (clone $seasonsQuery)->orderByDesc('crop_seasons.start_date')->value('crop_seasons.name');
        $totalHarvests = (clone $harvestsQuery)->count();
        $totalHarvestKg = (float) (clone $harvestsQuery)->sum('harvests.quantity');

        $pendingFarmingLogsCount = 0;
        if (Schema::hasTable('farming_logs')) {
            $pendingLogsQuery = DB::table('farming_logs')
                ->where('farming_logs.status', 'SUBMITTED');
            if ($coopId) {
                $pendingLogsQuery->join('crop_seasons', 'farming_logs.crop_season_id', '=', 'crop_seasons.id')
                    ->join('production_units', 'crop_seasons.production_unit_id', '=', 'production_units.id')
                    ->where('production_units.cooperative_id', $coopId);
            }
            $pendingFarmingLogsCount = $pendingLogsQuery->count();
        }

        // Low-stock count via grouped queries (matches MaterialService::calculateAvailableStock, SQLite & PostgreSQL safe)
        $materialsRows = (clone $materialsQuery)
            ->when(Schema::hasColumn('materials', 'deleted_at'), fn ($q) => $q->whereNull('deleted_at'))
            ->select('id', 'reorder_threshold')
            ->get();
        $lowStockCount = 0;
        if ($materialsRows->isNotEmpty()) {
            $matIds = $materialsRows->pluck('id')->all();
            $receiptTotals = DB::table('stock_receipt_lines as srl')
                ->join('stock_receipts as sr', 'srl.stock_receipt_id', '=', 'sr.id')
                ->where('sr.status', 'APPROVED')
                ->whereIn('srl.material_id', $matIds)
                ->groupBy('srl.material_id')
                ->select('srl.material_id', DB::raw('SUM(srl.quantity) as total'))
                ->pluck('total', 'material_id');
            $issueTotals = DB::table('stock_issue_lines as sil')
                ->join('stock_issues as si', 'sil.stock_issue_id', '=', 'si.id')
                ->where('si.status', 'APPROVED')
                ->whereIn('sil.material_id', $matIds)
                ->groupBy('sil.material_id')
                ->select('sil.material_id', DB::raw('SUM(sil.quantity) as total'))
                ->pluck('total', 'material_id');
            $countAdjustments = Schema::hasTable('stock_count_lines')
                ? DB::table('stock_count_lines as scl')
                    ->join('stock_counts as sc', 'scl.stock_count_id', '=', 'sc.id')
                    ->where('sc.status', 'APPROVED')
                    ->whereIn('scl.material_id', $matIds)
                    ->groupBy('scl.material_id')
                    ->select('scl.material_id', DB::raw('SUM(scl.difference) as total'))
                    ->pluck('total', 'material_id')
                : collect();
            $disposedTotals = (Schema::hasTable('material_batches') && Schema::hasColumn('material_batches', 'disposed_quantity'))
                ? DB::table('material_batches')
                    ->where('status', 'DISPOSED')
                    ->whereIn('material_id', $matIds)
                    ->groupBy('material_id')
                    ->select('material_id', DB::raw('SUM(disposed_quantity) as total'))
                    ->pluck('total', 'material_id')
                : collect();

            foreach ($materialsRows as $mat) {
                $available = max(
                    0.0,
                    (float) ($receiptTotals[$mat->id] ?? 0)
                    - (float) ($issueTotals[$mat->id] ?? 0)
                    + (float) ($countAdjustments[$mat->id] ?? 0)
                    - (float) ($disposedTotals[$mat->id] ?? 0)
                );
                if ($available < (float) ($mat->reorder_threshold ?? 0)) {
                    $lowStockCount++;
                }
            }
        }

        // Total inventory valuation (quantity * unit_cost) from active material batches
        $totalInventoryValue = 0.0;
        if (Schema::hasTable('material_batches')) {
            $batchQuery = DB::table('material_batches as mb')
                ->leftJoin('stock_receipt_lines as srl', 'mb.stock_receipt_line_id', '=', 'srl.id')
                ->where('mb.status', 'ACTIVE');
            if ($coopId) {
                $batchQuery->where('mb.cooperative_id', $coopId);
            }
            $totalInventoryValue = round((float) $batchQuery->sum(DB::raw(
                'mb.quantity * CASE WHEN COALESCE(mb.unit_cost, 0) > 0 THEN mb.unit_cost ELSE COALESCE(srl.unit_price, 0) END'
            )), 2);
        }

        return [
            'cooperative_id' => $coopId,
            // Flat fields for backward compatibility
            'total_members' => $totalMembers,
            'total_farm_plots' => $totalPlots,
            'total_active_seasons' => $activeSeasons,
            'total_ocop_products' => $totalProducts,
            'total_inventory_value' => $totalInventoryValue,
            'total_monthly_revenue' => $monthlyRevenue,
            'total_cash_balance' => $cashBalance,
            'total_receivables' => $totalReceivables,
            'total_harvest_kg' => round($totalHarvestKg, 2),
            // Detailed domain groups for 4-Tab Reporting Center
            'members' => [
                'total_members' => $totalMembers,
                'active_members' => $activeMembers,
                'pending_members' => $pendingMembers,
                'total_capital_contribution' => $totalCapital,
            ],
            'finance' => [
                'total_income' => $totalIncome,
                'total_expense' => $totalExpense,
                'net_balance' => $cashBalance,
                'total_receivables' => $totalReceivables,
                'pending_receivables_count' => $pendingReceivablesCount,
                'total_payables' => $totalPayables,
            ],
            'agriculture' => [
                'total_plots' => $totalPlots,
                'total_area_ha' => round($totalPlotAreaHa, 2),
                'active_crop_seasons' => $activeSeasons,
                'active_season_name' => $activeSeasonName,
                'pending_farming_logs_count' => $pendingFarmingLogsCount,
                'total_harvests' => $totalHarvests,
                'total_harvest_kg' => round($totalHarvestKg, 2),
            ],
            'inventory' => [
                'total_inventory_value' => $totalInventoryValue,
                'total_materials' => (clone $materialsQuery)->count(),
                'low_stock_count' => $lowStockCount,
                'total_warehouses' => (clone $warehousesQuery)->count(),
                'pending_issues_count' => DB::table('stock_issues')
                    ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
                    ->where('status', 'SUBMITTED')
                    ->count(),
                'pending_bom_issues_count' => DB::table('stock_issues')
                    ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
                    ->where('status', 'SUBMITTED')
                    ->whereNotNull('crop_season_id')
                    ->count(),
                'pending_receipts_count' => DB::table('stock_receipts')
                    ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
                    ->where('status', 'SUBMITTED')
                    ->count(),
            ],
            'products' => [
                'total_products' => $totalProducts,
            ],
            'ocop_applications' => [
                'total_applications' => $totalApplications,
                'status_breakdown' => $applicationStatuses,
            ],
            'generated_at' => now()->toIso8601String(),
        ];
    }

    public function getOcopReadiness(string $applicationId): array
    {
        $app = DB::table('ocop_applications')->where('id', $applicationId)->first();
        if (!$app) {
            throw new DomainException(
                "Không tìm thấy hồ sơ OCOP với ID: {$applicationId}",
                'APPLICATION_NOT_FOUND',
                null,
                404
            );
        }

        $tenantContext = app(TenantContext::class);
        if ($tenantContext->hasTenant() && $app->cooperative_id !== $tenantContext->getCooperativeId()) {
            throw new DomainException(
                'Bạn không có quyền xem mức độ sẵn sàng hồ sơ OCOP của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        $appModel = OcopApplicationModel::find($applicationId);
        $readiness = app(OcopReadinessService::class)->evaluate($appModel);

        return [
            'application_id' => $applicationId,
            'application_number' => $app->application_number ?? null,
            'status' => $app->status,
            'metrics' => [
                'total_indicators' => $readiness['self_assessment']['total_indicators'],
                'self_assessed_indicators' => $readiness['self_assessment']['assessed_indicators'],
                'evidence_linked_indicators' => $readiness['evidences']['valid_evidenced_indicators'],
                'rejected_evidences_count' => $readiness['evidences']['rejected_count'],
                'expired_evidences_count' => $readiness['evidences']['expired_count'],
                'expiring_soon_evidences_count' => $readiness['evidences']['expiring_soon_count'],
                'self_assessment_completion_rate' => $readiness['self_assessment']['criteria_percent'],
                'evidence_linkage_completion_rate' => $readiness['evidences']['evidence_percent'],
                'checklist_completion_rate' => $readiness['checklist']['checklist_percent'],
                'overall_readiness_score' => $readiness['overall_percentage'],
            ],
            'checklist' => [
                'dossier_info_completed' => !$readiness['is_snapshot_stale'],
                'self_assessment_min_threshold_met' => ($readiness['self_assessment']['criteria_percent'] >= 100.0),
                'evidence_attached_min_threshold_met' => ($readiness['evidences']['expired_count'] === 0 && $readiness['evidences']['rejected_count'] === 0),
                'is_ready_for_submission' => $readiness['is_ready_for_submission'],
            ],
            'progress' => [
                'evidence_linked_indicators' => $readiness['evidences']['valid_evidenced_indicators'],
                'rejected_evidences_count' => $readiness['evidences']['rejected_count'],
                'expired_evidences_count' => $readiness['evidences']['expired_count'],
                'overall_percentage' => $readiness['overall_percentage'],
            ],
            'alerts' => $readiness['alerts'],
            'submission_blockers' => $readiness['submission_blockers'],
            'generated_at' => now()->toIso8601String(),
        ];
    }

    public function getOcopAnalyticsSummary(?string $cooperativeId = null, ?string $criteriaVersionId = null): array
    {
        $tenantContext = app(TenantContext::class);
        $user = auth()->user();
        if ($tenantContext->hasTenant()) {
            $scopedCoopId = $tenantContext->getCooperativeId();
            if ($cooperativeId && $cooperativeId !== $scopedCoopId) {
                throw new DomainException('Bạn không có quyền truy cập phân tích OCOP của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
            }
            $coopId = $scopedCoopId;
        } else {
            $coopId = $cooperativeId ?: ($user ? $user->cooperative_id : null);
        }

        $coop = $coopId ? DB::table('cooperatives')->where('id', $coopId)->first() : null;
        $cooperativeName = $coop?->legal_name ?? 'Chưa xác định Hợp tác xã';

        // 1. Fetch Applications for Cooperative
        $appsQuery = DB::table('ocop_applications')
            ->join('products', 'ocop_applications.product_id', '=', 'products.id');

        if ($coopId) {
            $appsQuery->where('ocop_applications.cooperative_id', $coopId);
        }

        $apps = $appsQuery->select(
            'ocop_applications.id',
            'ocop_applications.application_number',
            'ocop_applications.criteria_version_id',
            'ocop_applications.status',
            'ocop_applications.submitted_at',
            'products.product_code',
            'products.product_name',
            'products.category as product_category'
        )->get();

        $appIds = $apps->pluck('id')->toArray();

        // Danh sách phiên bản tiêu chí đang có hồ sơ của HTX (cô lập Radar & Gap theo từng phiên bản để tránh trộn trục)
        $versionCounts = $apps->pluck('criteria_version_id')->filter()->countBy();
        $availableVersions = $versionCounts->isEmpty()
            ? collect()
            : DB::table('criteria_versions')
                ->whereIn('id', $versionCounts->keys()->all())
                ->orderByDesc('effective_from')
                ->get(['id', 'version_code', 'name', 'status', 'effective_from'])
                ->map(fn ($v) => [
                    'id' => $v->id,
                    'version_code' => $v->version_code,
                    'name' => $v->name,
                    'status' => $v->status,
                    'effective_from' => $v->effective_from,
                    'applications_count' => (int) ($versionCounts[$v->id] ?? 0),
                ])
                ->sortByDesc('applications_count')
                ->values();

        $activeVersionId = null;
        if ($criteriaVersionId !== null && $criteriaVersionId !== '') {
            $exists = DB::table('criteria_versions')->where('id', $criteriaVersionId)->exists();
            if ($exists) {
                $activeVersionId = $criteriaVersionId;
            }
        }
        if ($activeVersionId === null && $availableVersions->isNotEmpty()) {
            $activeVersionId = (string) $availableVersions->first()['id'];
        }
        if ($activeVersionId === null) {
            $activeVersionId = DB::table('criteria_versions')
                ->where('status', 'PUBLISHED')
                ->orderByDesc('effective_from')
                ->value('id');
        }

        $selectedVersionRow = $activeVersionId
            ? DB::table('criteria_versions')->where('id', $activeVersionId)->first(['id', 'version_code', 'name', 'status'])
            : null;

        $scopedAppIds = $activeVersionId
            ? $apps->where('criteria_version_id', $activeVersionId)->pluck('id')->values()->all()
            : $appIds;

        // 2. Metrics & Status breakdown
        $certifiedCount = 0;
        $submittedCount = 0;
        $selfEvaluatingCount = 0;
        $draftCount = 0;

        foreach ($apps as $a) {
            match ($a->status) {
                'APPROVED', 'CERTIFIED' => $certifiedCount++,
                'SUBMITTED', 'IN_EVALUATION' => $submittedCount++,
                'SELF_ASSESSING', 'SELF_EVALUATING', 'IN_PROGRESS', 'READY_FOR_SUBMISSION', 'NEED_REVISION' => $selfEvaluatingCount++,
                default => $draftCount++,
            };
        }

        // 3. Fetch Decisions
        $decisions = DB::table('final_decisions')
            ->whereIn('application_id', $appIds)
            ->get();

        $now = now();
        $activeDecisions = 0;
        $expiringSoon = 0;
        $expired = 0;
        $decisionList = [];

        foreach ($decisions as $d) {
            $app = $apps->firstWhere('id', $d->application_id);
            $effDate = $d->effective_date ? Carbon::parse($d->effective_date) : null;
            $expDate = $effDate ? $effDate->copy()->addMonths(36) : null;

            $daysLeft = $expDate ? (int) $now->diffInDays($expDate, false) : 0;
            if ($daysLeft > 90) {
                $activeDecisions++;
                $validityStatus = 'ACTIVE';
            } elseif ($daysLeft >= 0) {
                $expiringSoon++;
                $validityStatus = 'EXPIRING_SOON';
            } else {
                $expired++;
                $validityStatus = 'EXPIRED';
            }

            $starNum = match (strtoupper((string) $d->final_classification)) {
                'FIVE_STAR', '5_STAR' => 5,
                'FOUR_STAR', '4_STAR' => 4,
                'THREE_STAR', '3_STAR' => 3,
                default => 0,
            };

            $decisionList[] = [
                'id' => $d->id,
                'application_id' => $d->application_id,
                'decision_number' => $d->decision_number,
                'product_name' => $app?->product_name ?? 'Sản phẩm OCOP',
                'final_classification' => $d->final_classification,
                'star_rating' => $starNum,
                'effective_date' => $d->effective_date,
                'expiration_date' => $expDate?->format('Y-m-d'),
                'days_left' => max(0, $daysLeft),
                'validity_status' => $validityStatus,
            ];
        }

        // 4. Group Scores scoped strictly to $activeVersionId (không trộn trục 3 nhóm GA/GB/GC với 5 trụ cột P1..P5)
        $groupScores = empty($scopedAppIds)
            ? collect()
            : DB::table('self_assessments')
                ->join('indicators', 'self_assessments.indicator_id', '=', 'indicators.id')
                ->join('criteria', 'indicators.criterion_id', '=', 'criteria.id')
                ->join('criteria_groups', 'criteria.criteria_group_id', '=', 'criteria_groups.id')
                ->whereIn('self_assessments.application_id', $scopedAppIds)
                ->select(
                    'self_assessments.application_id',
                    'criteria_groups.code as group_code',
                    DB::raw('SUM(self_assessments.score) as score_sum')
                )
                ->groupBy('self_assessments.application_id', 'criteria_groups.code')
                ->get();

        $radarPillars = $this->buildRadarPillars($scopedAppIds, $groupScores, $activeVersionId);

        // 5. Star Distribution computed from real final decisions
        $threeStarCount = $decisions->whereIn('final_classification', ['THREE_STAR', '3_STAR'])->count();
        $fourStarCount = $decisions->whereIn('final_classification', ['FOUR_STAR', '4_STAR'])->count();
        $fiveStarCount = $decisions->whereIn('final_classification', ['FIVE_STAR', '5_STAR'])->count();
        $starDist = [
            ['star' => '3 sao', 'label' => '3 sao (Cấp Tỉnh - QĐ 1489)', 'count' => $threeStarCount, 'color' => '#0284c7'],
            ['star' => '4 sao', 'label' => '4 sao (Cấp Tỉnh)', 'count' => $fourStarCount, 'color' => '#059669'],
            ['star' => '5 sao', 'label' => '5 sao (Quốc gia)', 'count' => $fiveStarCount, 'color' => '#7c3aed'],
        ];

        // 6. Gap Analysis scoped to $scopedAppIds (đồng bộ cùng phiên bản tiêu chí đang chọn)
        $gapRows = empty($scopedAppIds)
            ? collect()
            : DB::table('self_assessments')
                ->join('indicators', 'self_assessments.indicator_id', '=', 'indicators.id')
                ->whereIn('self_assessments.application_id', $scopedAppIds)
                ->whereColumn('self_assessments.score', '<', 'indicators.max_score')
                ->select(
                    'indicators.code as indicator_code',
                    'indicators.name',
                    'indicators.max_score',
                    DB::raw('AVG(self_assessments.score) as avg_score')
                )
                ->groupBy('indicators.id', 'indicators.code', 'indicators.name', 'indicators.max_score')
                ->get()
                ->map(function ($row) {
                    $maxScore = (float) $row->max_score;
                    $avgScore = round((float) $row->avg_score, 1);
                    $gap = round(max(0, $maxScore - $avgScore), 1);
                    $urgency = $gap >= 5.0 ? 'HIGH' : ($gap >= 2.5 ? 'MEDIUM' : 'LOW');

                    return [
                        'indicator_code' => $row->indicator_code,
                        'name' => $row->name,
                        'max_score' => $maxScore,
                        'avg_score' => $avgScore,
                        'gap' => $gap,
                        'urgency' => $urgency,
                        'recommendation' => "Bổ sung minh chứng và thuyết minh giải trình cho chỉ tiêu {$row->indicator_code} để thu hẹp khoảng cách {$gap} điểm.",
                    ];
                })
                ->sortByDesc('gap')
                ->take(3)
                ->values();
        $gapAnalysis = $gapRows->all();

        // 7. Ocop Products Revenue (from Cash Income, excluding reversed pairs)
        $cashIncome = (float) DB::table('cash_transactions')
            ->where('transaction_type', 'INCOME')
            ->where('status', 'POSTED')
            ->whereNull('reversal_of_id')
            ->when($coopId, fn ($q) => $q->where('cooperative_id', $coopId))
            ->sum('amount');

        return [
            'cooperative_name' => $cooperativeName,
            'selected_criteria_version' => $selectedVersionRow ? [
                'id' => $selectedVersionRow->id,
                'version_code' => $selectedVersionRow->version_code,
                'name' => $selectedVersionRow->name,
                'status' => $selectedVersionRow->status,
            ] : null,
            'available_criteria_versions' => $availableVersions->all(),
            'summary_metrics' => [
                'total_products' => $apps->count(),
                'total_applications' => $apps->count(),
                'certified_count' => $certifiedCount,
                'submitted_count' => $submittedCount,
                'self_evaluating_count' => $selfEvaluatingCount,
                'draft_count' => $draftCount,
                'total_revenue' => $cashIncome,
            ],
            'star_distribution' => $starDist,
            'radar_pillars' => $radarPillars,
            'gap_analysis' => $gapAnalysis,
            'certification_lifecycle' => [
                'active_count' => $activeDecisions,
                'expiring_soon_count' => $expiringSoon,
                'expired_count' => $expired,
                'validity_period_months' => 36,
                'decisions' => $decisionList,
            ],
            'generated_at' => $now->toIso8601String(),
        ];
    }

    /** Trụ radar cô lập theo đúng 1 phiên bản tiêu chí (không trộn 3 nhóm QĐ 148 với 5 trụ cột ESG). */
    private function buildRadarPillars(iterable $appIds, Collection $groupScores, ?string $activeVersionId = null): array
    {
        $versionIds = $activeVersionId
            ? collect([$activeVersionId])
            : DB::table('ocop_applications')->whereIn('id', collect($appIds)->all())->pluck('criteria_version_id')->filter()->unique();
        if ($versionIds->isEmpty()) {
            $versionIds = DB::table('criteria_versions')->where('status', 'PUBLISHED')->orderByDesc('effective_from')->limit(1)->pluck('id');
        }

        $rows = DB::table('criteria_groups')
            ->leftJoin('criteria', 'criteria.criteria_group_id', '=', 'criteria_groups.id')
            ->leftJoin('indicators', 'indicators.criterion_id', '=', 'criteria.id')
            ->whereIn('criteria_groups.criteria_version_id', $versionIds->all())
            ->select('criteria_groups.id', 'criteria_groups.code', 'criteria_groups.name', 'criteria_groups.display_order', DB::raw('COALESCE(SUM(indicators.max_score), 0) as max_sum'))
            ->groupBy('criteria_groups.id', 'criteria_groups.code', 'criteria_groups.name', 'criteria_groups.display_order')
            ->orderBy('criteria_groups.display_order')
            ->orderBy('criteria_groups.code')
            ->get();

        // Giữ nguyên nhãn cũ cho cấu trúc QĐ 148 (40/25/35)
        $legacy = [
            'GA' => [40.0, 'Sản phẩm & Cộng đồng (Phần A)'],
            'GB' => [25.0, 'Khả năng tiếp thị (Phần B)'],
            'GC' => [35.0, 'Chất lượng sản phẩm (Phần C)'],
        ];

        return $rows->groupBy('code')->map(function ($sameCode, $code) use ($groupScores, $legacy) {
            $score = (float) ($groupScores->where('group_code', $code)->avg('score_sum') ?? 0.0);
            $max = round((float) $sameCode->avg('max_sum'), 1);
            [$legacyMax, $legacyLabel] = $legacy[$code] ?? [null, null];

            return [
                'subject' => $legacyMax === $max ? $legacyLabel : $sameCode->first()->name,
                'score' => round($score, 1),
                'maxScore' => $max,
                'fullMark' => $max,
                'percent' => $max > 0 ? round(($score / $max) * 100, 1) : 0.0,
            ];
        })->values()->all();
    }
}
