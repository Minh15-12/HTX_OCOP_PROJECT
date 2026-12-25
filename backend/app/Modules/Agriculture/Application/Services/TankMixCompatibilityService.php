<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;
use Modules\Agriculture\Application\Support\AgrochemicalCacheKeys;
use Modules\Agriculture\Domain\Enums\CompatibilitySeverity;
use Modules\Agriculture\Domain\ValueObjects\IcsPolicyConfig;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

/**
 * Two-Tier + Temporal Tank-Mix Compatibility Engine.
 * Evaluates banned ingredients, hard chemical/biological conflicts (CRITICAL_CONFLICT),
 * soft formulation/rotation warnings (CAUTION), temporal plot conflicts (21-day biocontrol,
 * 14-day oil/sulfur, IRAC/FRAC rotation), overdose heuristics, and W-A-L-E-S mixing order.
 */
class TankMixCompatibilityService
{
    public function __construct(
        private readonly AgrochemicalCatalogService $catalogService
    ) {}

    /**
     * Evaluate a list of tank items before spraying or during log creation/verification.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return array<string, mixed>
     */
    public function evaluate(
        array $items,
        ?string $plotId = null,
        ?string $activityDate = null,
        ?string $cooperativeId = null,
        string $activityType = 'SPRAYING',
        ?string $excludeLogId = null
    ): array {
        $evalDate = $activityDate ? Carbon::parse($activityDate) : now();
        $coopId = $cooperativeId ?: auth()->user()?->cooperative_id;
        $version = $this->catalogService->resolveVersionForDate($evalDate);

        $plot = $this->resolvePlot($plotId, $coopId);
        $plotAreaHa = $this->computePlotAreaHectares($plot);
        $icsPolicy = $this->resolveIcsPolicy($coopId);

        $warnings = [];
        $resolvedItems = [];
        $hasUnknownMaterial = false;
        $hasExternalPurchase = false;

        // 1. Authoritative enrichment & BANNED / REGULATORY_RESTRICTED check
        foreach ($items as $idx => $rawItem) {
            if (!is_array($rawItem)) {
                continue;
            }

            $enriched = $this->resolveTankItem($rawItem, $idx, $evalDate, $coopId);
            $resolvedItems[] = $enriched;

            if ($enriched['is_unknown_material']) {
                $hasUnknownMaterial = true;
            }
            if ($enriched['is_external_purchase']) {
                $hasExternalPurchase = true;
            }

            if ($enriched['is_restricted_material']) {
                $warnings[] = [
                    'rule_code' => 'SYS_MATERIAL_REGULATORY_RESTRICTED',
                    'severity' => CompatibilitySeverity::PROHIBITED->value,
                    'pair' => [$enriched['material_name']],
                    'reason' => $enriched['restricted_reason'] ?: "Vật tư '{$enriched['material_name']}' đã bị đình chỉ lưu hành/sử dụng theo thông tư mới.",
                    'recommendation' => 'Ngưng sử dụng ngay vật tư này và chọn hoạt chất thay thế được phép trong danh mục.',
                    'source_reference' => $version?->legal_document_no ?: 'Thông tư hiện hành BNN&MT',
                    'is_temporal' => false,
                ];
            }

            if ($enriched['banned_match']) {
                $match = $enriched['banned_match'];
                $warnings[] = [
                    'rule_code' => 'SYS_BANNED_INGREDIENT',
                    'severity' => CompatibilitySeverity::PROHIBITED->value,
                    'pair' => [$enriched['material_name'], $match['canonical_name']],
                    'reason' => "Hoạt chất '{$match['canonical_name']}' thuộc danh mục CẤM SỬ DỤNG theo {$match['legal_document_no']}.",
                    'recommendation' => 'Không được phép sử dụng dưới bất kỳ hình thức nào. Vui lòng loại bỏ khỏi bình pha.',
                    'source_reference' => $match['legal_document_no'],
                    'is_temporal' => false,
                ];
            }
        }

        // 2. Duplicate material / active ingredient & same-tank IRAC/FRAC resistance group detection
        $warnings = array_merge($warnings, $this->detectDuplicateIngredients($resolvedItems));

        // 3. Pairwise static rules (TAG_PAIR, FORMULATION_PAIR, INGREDIENT_PAIR)
        $activeRules = $this->catalogService->listRules($coopId)->where('is_active', true)->values();
        $warnings = array_merge($warnings, $this->evaluatePairwiseRules($resolvedItems, $activeRules));

        // 4. Temporal cross-log checks on the same plot (biocontrol protection, sulfur/oil delay, FRAC/IRAC rotation)
        if ($plot) {
            $warnings = array_merge(
                $warnings,
                $this->evaluateTemporalPlotRules($plot, $resolvedItems, $activeRules, $evalDate, $activityType, $excludeLogId, $icsPolicy)
            );
        }

        // 5. Dose sanity guard (overdose + severe underdose) & structured metrics
        $doseEval = $this->evaluateDoseSanity($resolvedItems, $plotAreaHa, $icsPolicy);
        $warnings = array_merge($warnings, $doseEval['warnings']);
        $doseMetrics = $doseEval['metrics'];

        // Sort warnings by severity descending
        usort($warnings, function (array $a, array $b) {
            $rankA = CompatibilitySeverity::fromString($a['severity'] ?? null)->rank();
            $rankB = CompatibilitySeverity::fromString($b['severity'] ?? null)->rank();

            return $rankB <=> $rankA;
        });

        // Overall severity & PHI calculation (authoritative server MAX PHI)
        $overall = CompatibilitySeverity::SAFE;
        foreach ($warnings as $warning) {
            $overall = CompatibilitySeverity::max(
                $overall,
                CompatibilitySeverity::fromString($warning['severity'] ?? null)
            );
        }

        $maxPhiDays = 0;
        foreach ($resolvedItems as $item) {
            if ($item['server_phi_days'] > $maxPhiDays) {
                $maxPhiDays = $item['server_phi_days'];
            }
        }

        // 6. W-A-L-E-S mixing sequence
        $walesOrder = $this->buildWalesOrder($resolvedItems);
        $requiresKcsLab = $overall === CompatibilitySeverity::CRITICAL_CONFLICT
            || $hasUnknownMaterial
            || $hasExternalPurchase;

        return [
            'overall_severity' => $overall->value,
            'catalog_version' => $version ? [
                'id' => $version->id,
                'version_code' => $version->version_code,
                'legal_document_no' => $version->legal_document_no,
                'effective_from' => $version->effective_from?->format('Y-m-d'),
            ] : null,
            'max_phi_days' => $maxPhiDays,
            'requires_kcs_lab' => $requiresKcsLab,
            'has_unknown_material' => $hasUnknownMaterial,
            'requires_jar_test' => count($resolvedItems) >= 2 && in_array($overall, [CompatibilitySeverity::CAUTION, CompatibilitySeverity::CRITICAL_CONFLICT], true),
            'warnings' => array_values($warnings),
            'dose_metrics' => $doseMetrics,
            'wales_order' => $walesOrder,
            'resolved_items' => $resolvedItems,
        ];
    }

    private function resolveIcsPolicy(?string $cooperativeId): IcsPolicyConfig
    {
        if (!$cooperativeId) {
            return new IcsPolicyConfig;
        }

        try {
            $cached = Cache::get(AgrochemicalCacheKeys::icsPolicyKey($cooperativeId));
            if (is_array($cached)) {
                return IcsPolicyConfig::fromArray($cached);
            }
        } catch (\Throwable) {
            // Fallback to DB lookup if cache driver is unavailable
        }

        if (!Schema::hasTable('cooperatives')) {
            return new IcsPolicyConfig;
        }

        $coop = CooperativeModel::find($cooperativeId);
        $legal = $coop?->legal_information ?? [];
        $saved = is_array($legal) ? ($legal['system_settings']['ics_policy'] ?? []) : [];

        return IcsPolicyConfig::fromArray(is_array($saved) ? $saved : []);
    }

    private function resolvePlot(?string $plotId, ?string $coopId): ?FarmPlotModel
    {
        if (!$plotId || !Schema::hasTable('farm_plots')) {
            return null;
        }

        $plot = FarmPlotModel::with(['productionUnit' => fn ($q) => $q->withoutGlobalScopes()])->find($plotId);
        if (!$plot) {
            return null;
        }

        if ($coopId && (!$plot->productionUnit || $plot->productionUnit->cooperative_id !== $coopId)) {
            throw new DomainException(
                'Thửa đất không thuộc hợp tác xã hiện tại',
                'ERR_TENANT_ACCESS_DENIED',
                ['plot_id' => $plotId],
                403
            );
        }

        return $plot;
    }

    private function computePlotAreaHectares(?FarmPlotModel $plot): float
    {
        if (!$plot || (float) $plot->area <= 0) {
            return 0.0;
        }

        $rawArea = (float) $plot->area;

        // Convention aligned with FarmPlotModel::calculateHarvestQuota: < 100 is hectares, >= 100 is m2
        return $rawArea < 100.0 ? $rawArea : ($rawArea / 10000.0);
    }

    /**
     * @param  array<string, mixed>  $raw
     * @return array<string, mixed>
     */
    private function resolveTankItem(array $raw, int $idx, Carbon $evalDate, ?string $coopId): array
    {
        $materialId = !empty($raw['material_id']) ? (string) $raw['material_id'] : null;
        $material = null;

        if ($materialId && Schema::hasTable('materials')) {
            $material = MaterialModel::withoutGlobalScopes()
                ->with('activeIngredient')
                ->where('id', $materialId)
                ->first();

            if ($material && $coopId && $material->cooperative_id !== $coopId) {
                throw new DomainException(
                    'Vật tư không thuộc hợp tác xã hiện tại',
                    'ERR_TENANT_ACCESS_DENIED',
                    ['material_id' => $materialId],
                    403
                );
            }
        }

        $safetyInfo = is_array($material?->safety_information) ? $material->safety_information : [];
        $materialName = trim((string) ($material?->name ?? $raw['material_name'] ?? 'Vật tư không xác định'));
        $rawActive = trim((string) ($raw['active_ingredient'] ?? $safetyInfo['active_ingredient'] ?? ''));

        // Time-accurate catalog ingredient lookup
        $ingredient = null;
        if ($material?->activeIngredient) {
            $ingredient = $this->catalogService->matchIngredient(
                $material->activeIngredient->canonical_name,
                $evalDate,
                $coopId
            ) ?? $material->activeIngredient;
        }

        if (!$ingredient) {
            $lookupQuery = $rawActive !== '' ? $rawActive : $materialName;
            $ingredient = $this->catalogService->matchIngredient($lookupQuery, $evalDate, $coopId);
        }

        if (!$ingredient && $rawActive !== '' && $materialName !== '' && $materialName !== $rawActive) {
            $ingredient = $this->catalogService->matchIngredient($materialName, $evalDate, $coopId);
        }

        $bannedMatch = $this->catalogService->detectBannedIngredient(
            trim($rawActive.' '.$materialName),
            $evalDate,
            $coopId
        );

        if (!$bannedMatch && $ingredient && $ingredient->regulatory_status === 'BANNED') {
            $version = $this->catalogService->resolveVersionForDate($evalDate);
            $bannedMatch = [
                'ingredient_id' => $ingredient->id,
                'canonical_name' => $ingredient->canonical_name,
                'matched_term' => $ingredient->normalized_name,
                'version_code' => $version?->version_code ?? 'ACTIVE',
                'legal_document_no' => $version?->legal_document_no ?: ($version?->version_code ?? 'Thông tư hiện hành'),
            ];
        }

        $materialPhi = (int) ($safetyInfo['phi_days'] ?? $safetyInfo['safety_interval_days'] ?? 0);
        $ingredientPhi = (int) ($ingredient?->default_phi_days ?? 0);
        $clientPhi = isset($raw['phi_days']) ? max(0, (int) $raw['phi_days']) : 0;
        $serverPhi = max($materialPhi, $ingredientPhi, $clientPhi);

        $tags = array_values(array_unique(array_filter(array_merge(
            is_array($ingredient?->compatibility_tags) ? $ingredient->compatibility_tags : [],
            is_array($safetyInfo['compatibility_tags'] ?? null) ? $safetyInfo['compatibility_tags'] : []
        ))));

        $resolvedActive = $ingredient?->canonical_name ?: ($rawActive !== '' ? $rawActive : 'Chưa xác định hoạt chất');
        $formulation = strtoupper(trim((string) ($ingredient?->formulation ?? $safetyInfo['formulation'] ?? $this->inferFormulation($materialName) ?? '')));
        $resistanceGroup = trim((string) ($ingredient?->resistance_group ?? $safetyInfo['resistance_group'] ?? ($raw['resistance_group'] ?? '')));

        $qtyApplied = isset($raw['quantity_applied']) ? (float) $raw['quantity_applied'] : 0.0;
        $dosePerTank = isset($raw['dose_per_tank']) ? (float) $raw['dose_per_tank'] : null;
        $tankCount = isset($raw['tank_count']) ? (float) $raw['tank_count'] : null;
        if ($qtyApplied <= 0 && $dosePerTank && $tankCount) {
            $qtyApplied = $dosePerTank * $tankCount;
        }

        return [
            'index' => $idx,
            'material_id' => $material?->id,
            'ingredient_id' => $ingredient?->id,
            'material_name' => $materialName,
            'item_type' => $raw['item_type'] ?? $material?->category ?? 'PESTICIDE',
            'active_ingredient' => $resolvedActive,
            'normalized_ingredient' => mb_strtolower($ingredient?->normalized_name ?? $resolvedActive),
            'resistance_group' => $resistanceGroup !== '' ? $resistanceGroup : null,
            'formulation' => $formulation !== '' ? $formulation : null,
            'compatibility_tags' => $tags,
            'server_phi_days' => $serverPhi,
            'quantity_applied' => $qtyApplied,
            'unit' => (string) ($raw['unit'] ?? $material?->usage_unit ?? $material?->unit ?? 'ml'),
            'dose_per_tank' => $dosePerTank,
            'tank_capacity_liters' => isset($raw['tank_capacity_liters']) ? (float) $raw['tank_capacity_liters'] : null,
            'tank_count' => $tankCount,
            'is_external_purchase' => (bool) ($raw['is_external_purchase'] ?? false),
            'is_unknown_material' => $material === null && $ingredient === null,
            'is_restricted_material' => $material?->regulatory_status === 'REGULATORY_RESTRICTED',
            'restricted_reason' => $material?->restricted_reason,
            'banned_match' => $bannedMatch,
            'recommended_dose_min' => $ingredient?->recommended_dose_min !== null ? (float) $ingredient->recommended_dose_min : null,
            'recommended_dose_max' => $ingredient?->recommended_dose_max !== null ? (float) $ingredient->recommended_dose_max : null,
            'dose_unit' => $ingredient?->dose_unit,
            'category' => $ingredient?->category ?? $material?->category,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    private function detectDuplicateIngredients(array $items): array
    {
        $warnings = [];
        $seenMaterials = [];
        $seenIngredients = [];
        $seenResistanceGroups = [];

        foreach ($items as $item) {
            $matId = $item['material_id'];
            if ($matId) {
                if (isset($seenMaterials[$matId])) {
                    $warnings[] = [
                        'rule_code' => 'SYS_DUPLICATE_MATERIAL',
                        'severity' => CompatibilitySeverity::CAUTION->value,
                        'pair' => [$item['material_name'], $seenMaterials[$matId]],
                        'reason' => "Vật tư '{$item['material_name']}' bị chọn trùng lặp trong cùng bình pha.",
                        'recommendation' => 'Gộp chung thành 1 dòng hoặc kiểm tra lại liều lượng tránh quá liều.',
                        'source_reference' => 'Kiểm tra chống trùng lặp Poka-Yoke',
                        'is_temporal' => false,
                    ];
                } else {
                    $seenMaterials[$matId] = $item['material_name'];
                }
            }

            $normIng = $item['normalized_ingredient'];
            $isDuplicateIngredient = false;
            if ($normIng !== '' && $normIng !== 'chưa xác định hoạt chất') {
                if (isset($seenIngredients[$normIng])) {
                    $isDuplicateIngredient = true;
                    $warnings[] = [
                        'rule_code' => 'SYS_DUPLICATE_ACTIVE_INGREDIENT',
                        'severity' => CompatibilitySeverity::CAUTION->value,
                        'pair' => [$seenIngredients[$normIng], $item['material_name']],
                        'reason' => "Hai sản phẩm thương mại chứa cùng hoạt chất '{$item['active_ingredient']}'. Pha chung làm tăng gấp đôi nồng độ và nguy cơ vượt ngưỡng dư lượng MRL.",
                        'recommendation' => 'Chỉ sử dụng 1 sản phẩm đại diện cho mỗi hoạt chất trong bình phun.',
                        'source_reference' => 'Nguyên tắc 4 đúng VietGAP',
                        'is_temporal' => false,
                    ];
                } else {
                    $seenIngredients[$normIng] = $item['material_name'];
                }
            }

            // Detect two distinct active ingredients sharing the exact same numbered IRAC / FRAC resistance group
            $resGroup = strtoupper(trim((string) ($item['resistance_group'] ?? '')));
            if (
                !$isDuplicateIngredient
                && $resGroup !== ''
                && preg_match('/^(IRAC|FRAC)\s+[A-Z0-9]+/i', $resGroup)
                && !preg_match('/^(IRAC|FRAC)\s+UN/i', $resGroup)
            ) {
                if (isset($seenResistanceGroups[$resGroup])) {
                    $warnings[] = [
                        'rule_code' => 'SYS_DUPLICATE_RESISTANCE_GROUP',
                        'severity' => CompatibilitySeverity::CAUTION->value,
                        'pair' => [$seenResistanceGroups[$resGroup], $item['material_name']],
                        'reason' => "Hai thuốc '{$seenResistanceGroups[$resGroup]}' và '{$item['material_name']}' cùng thuộc nhóm cơ chế kháng thuốc {$resGroup}. Pha chung trong một bình làm tăng tốc độ hình thành tính kháng và lãng phí chi phí.",
                        'recommendation' => 'Chỉ giữ lại 1 thuốc đại diện cho nhóm '.$resGroup.' trong lần phun này, luân phiên sang nhóm IRAC/FRAC khác ở đợt phun kế tiếp.',
                        'source_reference' => 'Nguyên tắc quản lý tính kháng IRAC / FRAC',
                        'is_temporal' => false,
                    ];
                } else {
                    $seenResistanceGroups[$resGroup] = $item['material_name'];
                }
            }
        }

        return $warnings;
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    private function evaluatePairwiseRules(array $items, Collection $rules): array
    {
        $warnings = [];
        $count = count($items);
        $emittedKeys = [];

        for ($i = 0; $i < $count; $i++) {
            for ($j = $i + 1; $j < $count; $j++) {
                $a = $items[$i];
                $b = $items[$j];

                foreach ($rules as $rule) {
                    if ($rule->match_type === 'TEMPORAL_WINDOW') {
                        continue;
                    }

                    if ($this->ruleMatchesPair($rule, $a, $b)) {
                        $dedupKey = $rule->rule_code.'|'.min($i, $j).'|'.max($i, $j);
                        if (isset($emittedKeys[$dedupKey])) {
                            continue;
                        }
                        $emittedKeys[$dedupKey] = true;

                        $warnings[] = [
                            'rule_code' => $rule->rule_code,
                            'severity' => $rule->severity,
                            'pair' => [$a['material_name'], $b['material_name']],
                            'reason' => $rule->reason,
                            'recommendation' => $rule->recommendation ?: 'Kiểm tra kỹ nhãn sản phẩm hoặc tách thành 2 bình riêng.',
                            'source_reference' => $rule->source_reference ?: 'Kho tri thức nông dược HTX',
                            'is_temporal' => false,
                        ];
                    }
                }
            }
        }

        return $warnings;
    }

    private function ruleMatchesPair(object $rule, array $a, array $b): bool
    {
        $left = strtoupper(trim((string) $rule->left_key));
        $right = strtoupper(trim((string) $rule->right_key));

        return match ($rule->match_type) {
            'TAG_PAIR' => (in_array($left, $a['compatibility_tags'], true) && in_array($right, $b['compatibility_tags'], true))
                || (in_array($right, $a['compatibility_tags'], true) && in_array($left, $b['compatibility_tags'], true)),

            'FORMULATION_PAIR' => ($a['formulation'] === $left && $b['formulation'] === $right)
                || ($a['formulation'] === $right && $b['formulation'] === $left),

            'INGREDIENT_PAIR' => ($this->ingredientMatchesKey($a, $left) && $this->ingredientMatchesKey($b, $right))
                || ($this->ingredientMatchesKey($a, $right) && $this->ingredientMatchesKey($b, $left)),

            default => false,
        };
    }

    private function ingredientMatchesKey(array $item, string $key): bool
    {
        $k = mb_strtolower(trim($key));
        if ($k === '') {
            return false;
        }

        return str_contains(mb_strtolower($item['active_ingredient']), $k)
            || str_contains(mb_strtolower($item['material_name']), $k);
    }

    /**
     * Evaluate temporal conflict windows and IRAC/FRAC rotation on the same farm plot.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    private function evaluateTemporalPlotRules(
        FarmPlotModel $plot,
        array $items,
        Collection $rules,
        Carbon $evalDate,
        string $activityType,
        ?string $excludeLogId,
        IcsPolicyConfig $icsPolicy
    ): array {
        if (!Schema::hasTable('farming_logs')) {
            return [];
        }

        $maxWindowDays = max(30, $icsPolicy->biocontrolProtectionDays, (int) ($rules->max('window_days') ?? 30));
        $windowStart = $evalDate->copy()->subDays($maxWindowDays)->toDateString();
        $windowEnd = $evalDate->copy()->addDays($maxWindowDays)->toDateString();
        $recentQuery = FarmingLogModel::with(['items.ingredient', 'material.activeIngredient'])
            ->where('plot_id', $plot->id)
            ->whereNotIn('status', ['REJECTED', 'VOIDED'])
            ->whereDate('activity_date', '>=', $windowStart)
            ->whereDate('activity_date', '<=', $windowEnd)
            ->orderByDesc('activity_date');

        if ($excludeLogId) {
            $recentQuery->where('id', '!=', $excludeLogId);
        }

        $recentLogs = $recentQuery->get();
        if ($recentLogs->isEmpty()) {
            return [];
        }

        $warnings = [];
        $temporalRules = $rules->where('match_type', 'TEMPORAL_WINDOW');
        $seenRuleLog = [];
        $isCurrentBiocontrol = strtoupper($activityType) === 'BIOCONTROL';

        foreach ($recentLogs as $pastLog) {
            $daysApart = (int) abs($evalDate->diffInDays(Carbon::parse($pastLog->activity_date)));
            $pastTags = $this->extractTagsFromLog($pastLog);
            $pastActivity = strtoupper((string) $pastLog->activity_type);

            foreach ($temporalRules as $rule) {
                $left = strtoupper(trim((string) $rule->left_key));
                $right = strtoupper(trim((string) $rule->right_key));
                $win = $left === 'BIOCONTROL'
                    ? $icsPolicy->biocontrolProtectionDays
                    : (int) ($rule->window_days ?? 0);
                if ($win <= 0 || $daysApart > $win) {
                    continue;
                }

                foreach ($items as $item) {
                    $matched = false;
                    // Check Biocontrol recent log -> chemical insecticide today (or vice versa)
                    if ($left === 'BIOCONTROL' && ($pastActivity === 'BIOCONTROL' || in_array('BIOCONTROL', $pastTags, true))) {
                        if (in_array($right, $item['compatibility_tags'], true)) {
                            $matched = true;
                        }
                    } elseif ($left === 'BIOCONTROL' && $isCurrentBiocontrol && in_array($right, $pastTags, true)) {
                        $matched = true;
                    } else {
                        // General tag pair across dates within window_days
                        $pastHasLeftCurrentHasRight = in_array($left, $pastTags, true) && in_array($right, $item['compatibility_tags'], true);
                        $pastHasRightCurrentHasLeft = in_array($right, $pastTags, true) && in_array($left, $item['compatibility_tags'], true);
                        $matched = $pastHasLeftCurrentHasRight || $pastHasRightCurrentHasLeft;
                    }

                    if ($matched) {
                        // Prevent duplicate warnings on same (pastLog, item, severity/window)
                        $dedupKey = "{$pastLog->id}|{$item['material_name']}|{$rule->severity}|{$win}";
                        if (isset($seenRuleLog[$dedupKey])) {
                            continue;
                        }
                        $seenRuleLog[$dedupKey] = true;

                        $warnings[] = [
                            'rule_code' => $rule->rule_code,
                            'severity' => $rule->severity,
                            'pair' => [$item['material_name'], "Nhật ký {$pastLog->activity_date?->format('d/m/Y')} ({$pastLog->activity_type})"],
                            'reason' => "{$rule->reason} (Lần xử lý trước cách {$daysApart} ngày, ngưỡng bảo vệ {$win} ngày).",
                            'recommendation' => $rule->recommendation ?: "Chờ đủ {$win} ngày sau lần xử lý trước.",
                            'source_reference' => $rule->source_reference ?: 'Quy định cách ly sinh thái & hóa học',
                            'is_temporal' => true,
                        ];
                    }
                }

                // Special case: current activity is BIOCONTROL without chemical items, but past log had CHEM_INSECTICIDE within 21d
                if ($isCurrentBiocontrol && empty($items) && $left === 'BIOCONTROL' && in_array($right, $pastTags, true)) {
                    $dedupKey = "{$pastLog->id}|BIOCONTROL_EMPTY|{$rule->severity}|{$win}";
                    if (!isset($seenRuleLog[$dedupKey])) {
                        $seenRuleLog[$dedupKey] = true;
                        $warnings[] = [
                            'rule_code' => $rule->rule_code,
                            'severity' => CompatibilitySeverity::CAUTION->value,
                            'pair' => ['Thả thiên địch', "Phun thuốc {$pastLog->activity_date?->format('d/m/Y')}"],
                            'reason' => "Thửa đất vừa phun thuốc nhóm {$right} cách đây {$daysApart} ngày; dư lượng có thể ảnh hưởng thiên địch mới thả.",
                            'recommendation' => 'Kiểm tra tồn dư trước khi thả đại trà thiên địch.',
                            'source_reference' => $rule->source_reference ?: 'Quy trình IPM',
                            'is_temporal' => true,
                        ];
                    }
                }
            }
        }

        // Check IRAC / FRAC resistance group rotation within 21 days
        foreach ($items as $item) {
            $resGroup = strtoupper((string) ($item['resistance_group'] ?? ''));
            if ($resGroup === '' || (!str_starts_with($resGroup, 'IRAC') && !str_starts_with($resGroup, 'FRAC'))) {
                continue;
            }

            $sameGroupLogs = $recentLogs->filter(function (FarmingLogModel $log) use ($resGroup) {
                if (strtoupper((string) $log->resistance_group) === $resGroup) {
                    return true;
                }
                foreach ($log->items as $pastItem) {
                    if (strtoupper((string) ($pastItem->resistance_group ?? $pastItem->ingredient?->resistance_group ?? '')) === $resGroup) {
                        return true;
                    }
                }

                return false;
            });

            if ($sameGroupLogs->isNotEmpty()) {
                $warnings[] = [
                    'rule_code' => 'SYS_RESISTANCE_ROTATION',
                    'severity' => CompatibilitySeverity::CAUTION->value,
                    'pair' => [$item['material_name'], $resGroup],
                    'reason' => "Nhóm kháng thuốc {$resGroup} đã được sử dụng trên thửa {$plot->plot_code} trong 30 ngày gần đây ({$sameGroupLogs->count()} lần). Phun lặp lại làm tăng nguy cơ kháng thuốc.",
                    'recommendation' => 'Khuyến nghị luân phiên sang hoạt chất thuộc nhóm IRAC/FRAC khác ở lần phun kế tiếp.',
                    'source_reference' => 'Nguyên tắc quản lý tính kháng IRAC / FRAC',
                    'is_temporal' => true,
                ];
            }
        }

        return $warnings;
    }

    /**
     * @return array<int, string>
     */
    private function extractTagsFromLog(FarmingLogModel $log): array
    {
        $tags = [];
        if (strtoupper((string) $log->activity_type) === 'BIOCONTROL') {
            $tags[] = 'BIOCONTROL';
        }

        foreach ($log->items as $item) {
            if (is_array($item->compatibility_tags_snapshot)) {
                $tags = array_merge($tags, $item->compatibility_tags_snapshot);
            }
            if (is_array($item->ingredient?->compatibility_tags)) {
                $tags = array_merge($tags, $item->ingredient->compatibility_tags);
            }
            if ($item->ingredient?->category === 'CHEMICAL' && str_contains(strtoupper((string) $item->resistance_group), 'IRAC')) {
                $tags[] = 'CHEM_INSECTICIDE';
            }
        }

        if ($log->material?->activeIngredient && is_array($log->material->activeIngredient->compatibility_tags)) {
            $tags = array_merge($tags, $log->material->activeIngredient->compatibility_tags);
        }

        return array_values(array_unique(array_filter(array_map('strtoupper', $tags))));
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     * @return array{warnings: array<int, array<string, mixed>>, metrics: array<int, array<string, mixed>>}
     */
    private function evaluateDoseSanity(array $items, float $plotAreaHa, IcsPolicyConfig $icsPolicy): array
    {
        if ($plotAreaHa <= 0) {
            return ['warnings' => [], 'metrics' => []];
        }

        $warnings = [];
        $metrics = [];
        $overdoseThreshold = max(1.05, $icsPolicy->doseWarnRatioAlert);
        $underdoseThreshold = max(0.05, $icsPolicy->doseLowerRatioAlert);

        foreach ($items as $item) {
            $minDose = $item['recommended_dose_min'] ?? null;
            $maxDose = $item['recommended_dose_max'];
            $doseUnit = strtolower((string) ($item['dose_unit'] ?? ''));
            $qty = (float) ($item['quantity_applied'] ?? 0);

            if (!$maxDose || $maxDose <= 0 || $qty <= 0 || $doseUnit === '') {
                continue;
            }

            $baseQty = $this->convertQtyToDoseBaseUnit($qty, (string) $item['unit'], $doseUnit);
            if ($baseQty === null) {
                continue;
            }

            $impliedRatePerHa = round($baseQty / $plotAreaHa, 2);
            $maxRatio = round($impliedRatePerHa / $maxDose, 2);
            $minRatio = ($minDose && $minDose > 0) ? round($impliedRatePerHa / $minDose, 2) : null;

            $metrics[] = [
                'material_name' => $item['material_name'],
                'plot_area_ha' => round($plotAreaHa, 4),
                'implied_rate_per_ha' => $impliedRatePerHa,
                'recommended_min' => $minDose,
                'recommended_max' => $maxDose,
                'dose_unit' => $item['dose_unit'],
                'max_ratio' => $maxRatio,
                'min_ratio' => $minRatio,
            ];

            if ($impliedRatePerHa > ($maxDose * $overdoseThreshold)) {
                $warnings[] = [
                    'rule_code' => 'SYS_DOSE_SANITY_OVERDOSE',
                    'severity' => CompatibilitySeverity::CAUTION->value,
                    'pair' => [$item['material_name']],
                    'reason' => sprintf(
                        "Liều lượng thực tế của '%s' ước tính %.1f %s (vượt %.2fx ngưỡng khuyến cáo tối đa %.1f %s trên %.2f ha, ngưỡng cảnh báo HTX %.2fx). Có thể gây cháy lá hoặc vượt MRL.",
                        $item['material_name'],
                        $impliedRatePerHa,
                        $item['dose_unit'],
                        $maxRatio,
                        $maxDose,
                        $item['dose_unit'],
                        $plotAreaHa,
                        $overdoseThreshold
                    ),
                    'recommendation' => 'Kiểm tra lại đơn vị nhập (ml vs lít, g vs kg) hoặc xác nhận lại số bình phun thực tế.',
                    'source_reference' => 'Giới hạn liều lượng nhãn đăng ký VietGAP & Quy chế ICS HTX',
                    'is_temporal' => false,
                ];
            } elseif ($minDose && $minDose > 0 && $impliedRatePerHa < ($minDose * $underdoseThreshold)) {
                $warnings[] = [
                    'rule_code' => 'SYS_DOSE_SANITY_UNDERDOSE',
                    'severity' => CompatibilitySeverity::CAUTION->value,
                    'pair' => [$item['material_name']],
                    'reason' => sprintf(
                        "Liều lượng thực tế của '%s' ước tính %.1f %s (chỉ đạt %.2fx mức tối thiểu %.1f %s trên %.2f ha, dưới ngưỡng loãng %.2fx của HTX). Phun quá loãng dễ làm sâu bệnh nhờn/kháng thuốc.",
                        $item['material_name'],
                        $impliedRatePerHa,
                        $item['dose_unit'],
                        $minRatio,
                        $minDose,
                        $item['dose_unit'],
                        $plotAreaHa,
                        $underdoseThreshold
                    ),
                    'recommendation' => 'Kiểm tra lại số bình phun cho toàn thửa hoặc đơn vị liều lượng (g vs kg, ml vs lít) để bảo đảm đủ nồng độ đặc trị.',
                    'source_reference' => 'Nguyên tắc 4 đúng VietGAP & Quy chế ICS HTX',
                    'is_temporal' => false,
                ];
            }
        }

        return ['warnings' => $warnings, 'metrics' => $metrics];
    }

    private function convertQtyToDoseBaseUnit(float $qty, string $inputUnit, string $targetDoseUnit): ?float
    {
        $u = mb_strtolower(trim($inputUnit));
        $target = mb_strtolower(trim($targetDoseUnit));

        if (str_starts_with($target, 'ml/')) {
            return match ($u) {
                'ml', 'cc' => $qty,
                'l', 'lít', 'lit', 'liter' => $qty * 1000.0,
                default => null,
            };
        }

        if (str_starts_with($target, 'l/') || str_starts_with($target, 'lít/')) {
            return match ($u) {
                'ml', 'cc' => $qty / 1000.0,
                'l', 'lít', 'lit', 'liter' => $qty,
                default => null,
            };
        }

        if (str_starts_with($target, 'g/')) {
            return match ($u) {
                'g', 'gr', 'gram' => $qty,
                'kg', 'kilogram' => $qty * 1000.0,
                default => null,
            };
        }

        if (str_starts_with($target, 'kg/')) {
            return match ($u) {
                'g', 'gr', 'gram' => $qty / 1000.0,
                'kg', 'kilogram' => $qty,
                default => null,
            };
        }

        return null;
    }

    /**
     * Build standard W-A-L-E-S tank mixing sequence.
     *
     * @param  array<int, array<string, mixed>>  $items
     * @return array<int, array<string, mixed>>
     */
    private function buildWalesOrder(array $items): array
    {
        if (empty($items)) {
            return [];
        }

        $ranked = array_map(function (array $item) {
            $form = strtoupper((string) ($item['formulation'] ?? ''));
            $tags = $item['compatibility_tags'];

            if (in_array($form, ['WP', 'WG', 'WDG', 'DF', 'SP'], true)) {
                $step = ['rank' => 1, 'code' => 'W', 'label' => 'Bột thấm nước / Cốm hòa tan (WP, WG, SP)'];
            } elseif (in_array($form, ['SC', 'FS', 'SE', 'OD'], true) || in_array('BIO_FUNGUS', $tags, true) || in_array('BIO_BACTERIA', $tags, true)) {
                $step = ['rank' => 2, 'code' => 'A', 'label' => 'Huyền phù đậm đặc / Chế phẩm sinh học (SC, OD, Bio)'];
            } elseif (in_array($form, ['SL', 'AS', 'SG'], true) || in_array('CALCIUM', $tags, true) || in_array('PHOSPHATE_SULFATE', $tags, true)) {
                $step = ['rank' => 3, 'code' => 'L', 'label' => 'Dung dịch hòa tan hoàn toàn / Phân bón lá (SL)'];
            } elseif (in_array($form, ['EC', 'EW', 'ME', 'DC'], true) || in_array('OIL_NEEM', $tags, true)) {
                $step = ['rank' => 4, 'code' => 'E', 'label' => 'Nhũ dầu / Dầu khoáng (EC, DC, EW, Oil)'];
            } else {
                $step = ['rank' => 5, 'code' => 'S', 'label' => 'Chất bám dính / Điều chỉnh pH / Khác'];
            }

            return array_merge($step, [
                'material_name' => $item['material_name'],
                'active_ingredient' => $item['active_ingredient'],
                'formulation' => $form ?: 'N/A',
            ]);
        }, $items);

        usort($ranked, fn ($a, $b) => $a['rank'] <=> $b['rank']);

        return array_values($ranked);
    }

    private function inferFormulation(string $name): ?string
    {
        if (preg_match('/\b(WP|WG|WDG|SC|SL|EC|EW|OD|DC|SP|ME|FS|DF)\b/i', $name, $m)) {
            return strtoupper($m[1]);
        }

        return null;
    }
}
