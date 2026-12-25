<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Domain\Enums\CompatibilitySeverity;
use Modules\Agriculture\Infrastructure\Persistence\Models\TankMixRecipeModel;
use Modules\Audit\Application\Services\AuditService;

class TankMixRecipeService
{
    public function __construct(
        private readonly TankMixCompatibilityService $compatibilityService,
        private readonly AuditService $auditService
    ) {}

    /**
     * List cooperative standard tank-mix recipes with live re-validation against current active circular.
     *
     * @return Collection<int, TankMixRecipeModel>
     */
    public function listForCooperative(
        string $cooperativeId,
        ?string $status = null,
        ?string $search = null
    ): Collection {
        $query = TankMixRecipeModel::withoutTenantScope()
            ->with(['creator:id,full_name,username', 'updater:id,full_name,username'])
            ->where('cooperative_id', $cooperativeId);

        if ($status && in_array(strtoupper($status), ['ACTIVE', 'ARCHIVED'], true)) {
            $query->where('status', strtoupper($status));
        }

        if ($search !== null && trim($search) !== '') {
            $term = mb_strtolower(trim($search));
            $query->where(function ($q) use ($term) {
                $q->whereRaw('LOWER(name) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(recipe_code) LIKE ?', ["%{$term}%"])
                    ->orWhereRaw('LOWER(COALESCE(target_pest, \'\')) LIKE ?', ["%{$term}%"]);
            });
        }

        $recipes = $query
            ->orderByRaw("CASE WHEN status = 'ACTIVE' THEN 0 ELSE 1 END")
            ->orderByDesc('updated_at')
            ->get();

        return $recipes->map(fn (TankMixRecipeModel $recipe) => $this->attachLiveCompliance($recipe, $cooperativeId));
    }

    /**
     * Save a new cooperative standard tank-mix recipe after authoritative server-side compatibility verification.
     *
     * @param  array<string, mixed>  $data
     */
    public function createRecipe(string $cooperativeId, array $data, ?string $actorId = null): TankMixRecipeModel
    {
        $items = $this->normalizeItems(is_array($data['items'] ?? null) ? $data['items'] : []);
        if (empty($items)) {
            throw new DomainException(
                'Công thức phối trộn phải có ít nhất 1 loại thuốc hoặc hoạt chất.',
                'ERR_RECIPE_EMPTY_ITEMS',
                null,
                422
            );
        }

        // Authoritative server-side Tank-Mix evaluation (never trust client-submitted severity)
        $eval = $this->compatibilityService->evaluate(
            items: $items,
            plotId: null,
            activityDate: now()->toDateString(),
            cooperativeId: $cooperativeId,
            activityType: 'SPRAYING'
        );

        $severity = (string) ($eval['overall_severity'] ?? CompatibilitySeverity::SAFE->value);
        if (in_array($severity, [CompatibilitySeverity::PROHIBITED->value, CompatibilitySeverity::CRITICAL_CONFLICT->value], true)) {
            $firstReason = $eval['warnings'][0]['reason'] ?? 'Công thức có hoạt chất cấm hoặc tương kỵ nghiêm trọng.';

            throw new DomainException(
                "Không thể lưu làm Công thức Chuẩn HTX vì phát hiện mức {$severity}: {$firstReason}",
                'ERR_UNSAFE_RECIPE_NOT_ALLOWED',
                [
                    'overall_severity' => $severity,
                    'warnings' => $eval['warnings'] ?? [],
                ],
                422
            );
        }

        return DB::transaction(function () use ($cooperativeId, $data, $items, $eval, $severity, $actorId) {
            $recipeCode = $this->resolveNextRecipeCode($cooperativeId, $data['recipe_code'] ?? null);

            $recipe = TankMixRecipeModel::withoutTenantScope()->create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $cooperativeId,
                'recipe_code' => $recipeCode,
                'name' => trim((string) $data['name']),
                'target_pest' => isset($data['target_pest']) && trim((string) $data['target_pest']) !== ''
                    ? trim((string) $data['target_pest'])
                    : null,
                'crop_name' => isset($data['crop_name']) && trim((string) $data['crop_name']) !== ''
                    ? trim((string) $data['crop_name'])
                    : null,
                'tank_capacity_liters' => max(1.0, (float) ($data['tank_capacity_liters'] ?? 20.0)),
                'items' => $items,
                'overall_severity' => $severity,
                'max_phi_days' => (int) ($eval['max_phi_days'] ?? 0),
                'catalog_version_code' => $eval['catalog_version']['version_code'] ?? null,
                'notes' => isset($data['notes']) && trim((string) $data['notes']) !== ''
                    ? trim((string) $data['notes'])
                    : null,
                'status' => 'ACTIVE',
                'created_by' => $actorId,
                'updated_by' => $actorId,
            ]);

            $this->auditService->log(
                action: 'TANK_MIX_RECIPE_CREATED',
                entityType: 'TankMixRecipe',
                entityId: $recipe->id,
                before: null,
                after: [
                    'recipe_code' => $recipe->recipe_code,
                    'name' => $recipe->name,
                    'overall_severity' => $recipe->overall_severity,
                    'max_phi_days' => $recipe->max_phi_days,
                    'catalog_version_code' => $recipe->catalog_version_code,
                    'items_count' => count($items),
                ],
                actorId: $actorId,
                cooperativeId: $cooperativeId
            );

            $recipe->load(['creator:id,full_name,username', 'updater:id,full_name,username']);

            return $this->attachLiveCompliance($recipe, $cooperativeId, $eval);
        });
    }

    public function archiveRecipe(string $cooperativeId, string $recipeId, ?string $actorId = null): TankMixRecipeModel
    {
        return DB::transaction(function () use ($cooperativeId, $recipeId, $actorId) {
            $recipe = TankMixRecipeModel::withoutTenantScope()
                ->where('id', $recipeId)
                ->where('cooperative_id', $cooperativeId)
                ->lockForUpdate()
                ->first();

            if (!$recipe) {
                throw new DomainException(
                    'Không tìm thấy công thức phối trộn thuộc Hợp tác xã hiện tại.',
                    'ERR_RECIPE_NOT_FOUND',
                    ['recipe_id' => $recipeId],
                    404
                );
            }

            $before = ['status' => $recipe->status];
            $recipe->update([
                'status' => 'ARCHIVED',
                'updated_by' => $actorId,
            ]);

            $this->auditService->log(
                action: 'TANK_MIX_RECIPE_ARCHIVED',
                entityType: 'TankMixRecipe',
                entityId: $recipe->id,
                before: $before,
                after: ['status' => 'ARCHIVED', 'recipe_code' => $recipe->recipe_code],
                actorId: $actorId,
                cooperativeId: $cooperativeId
            );

            $recipe->load(['creator:id,full_name,username', 'updater:id,full_name,username']);

            return $this->attachLiveCompliance($recipe, $cooperativeId);
        });
    }

    public function restoreRecipe(string $cooperativeId, string $recipeId, ?string $actorId = null): TankMixRecipeModel
    {
        return DB::transaction(function () use ($cooperativeId, $recipeId, $actorId) {
            $recipe = TankMixRecipeModel::withoutTenantScope()
                ->where('id', $recipeId)
                ->where('cooperative_id', $cooperativeId)
                ->lockForUpdate()
                ->first();

            if (!$recipe) {
                throw new DomainException(
                    'Không tìm thấy công thức phối trộn thuộc Hợp tác xã hiện tại.',
                    'ERR_RECIPE_NOT_FOUND',
                    ['recipe_id' => $recipeId],
                    404
                );
            }

            // Re-validate before allowing restoration in case a new circular banned an ingredient
            $eval = $this->compatibilityService->evaluate(
                items: is_array($recipe->items) ? $recipe->items : [],
                plotId: null,
                activityDate: now()->toDateString(),
                cooperativeId: $cooperativeId,
                activityType: 'SPRAYING'
            );

            $liveSeverity = (string) ($eval['overall_severity'] ?? CompatibilitySeverity::SAFE->value);
            if (in_array($liveSeverity, [CompatibilitySeverity::PROHIBITED->value, CompatibilitySeverity::CRITICAL_CONFLICT->value], true)) {
                throw new DomainException(
                    'Không thể khôi phục công thức vì hiện tại đã vi phạm Thông tư hoặc có tương kỵ nghiêm trọng.',
                    'ERR_UNSAFE_RECIPE_NOT_ALLOWED',
                    ['overall_severity' => $liveSeverity],
                    422
                );
            }

            $before = ['status' => $recipe->status];
            $recipe->update([
                'status' => 'ACTIVE',
                'overall_severity' => $liveSeverity,
                'max_phi_days' => (int) ($eval['max_phi_days'] ?? $recipe->max_phi_days),
                'catalog_version_code' => $eval['catalog_version']['version_code'] ?? $recipe->catalog_version_code,
                'updated_by' => $actorId,
            ]);

            $this->auditService->log(
                action: 'TANK_MIX_RECIPE_RESTORED',
                entityType: 'TankMixRecipe',
                entityId: $recipe->id,
                before: $before,
                after: ['status' => 'ACTIVE', 'recipe_code' => $recipe->recipe_code],
                actorId: $actorId,
                cooperativeId: $cooperativeId
            );

            $recipe->load(['creator:id,full_name,username', 'updater:id,full_name,username']);

            return $this->attachLiveCompliance($recipe, $cooperativeId, $eval);
        });
    }

    /**
     * @param  array<int, array<string, mixed>>  $rawItems
     * @return array<int, array<string, mixed>>
     */
    private function normalizeItems(array $rawItems): array
    {
        $normalized = [];
        foreach (array_slice($rawItems, 0, 4) as $item) {
            if (!is_array($item)) {
                continue;
            }
            $name = trim((string) ($item['material_name'] ?? $item['active_ingredient'] ?? ''));
            $active = trim((string) ($item['active_ingredient'] ?? ''));
            if ($name === '' && $active === '') {
                continue;
            }

            $source = strtoupper(trim((string) ($item['source'] ?? 'CATALOG')));
            if (!in_array($source, ['WAREHOUSE', 'CATALOG', 'CUSTOM'], true)) {
                $source = !empty($item['material_id']) ? 'WAREHOUSE' : 'CATALOG';
            }

            $normalized[] = [
                'source' => $source,
                'material_id' => !empty($item['material_id']) ? (string) $item['material_id'] : null,
                'material_name' => $name !== '' ? $name : $active,
                'active_ingredient' => $active !== '' ? $active : $name,
                'quantity_applied' => max(0.01, (float) ($item['quantity_applied'] ?? 25)),
                'unit' => trim((string) ($item['unit'] ?? 'ml')) ?: 'ml',
                'phi_days' => max(0, (int) ($item['phi_days'] ?? 0)),
                'formulation' => isset($item['formulation']) ? trim((string) $item['formulation']) : null,
                'category' => isset($item['category']) ? trim((string) $item['category']) : null,
                'resistance_group' => isset($item['resistance_group']) ? trim((string) $item['resistance_group']) : null,
                'compatibility_tags' => is_array($item['compatibility_tags'] ?? null)
                    ? array_values(array_unique(array_filter($item['compatibility_tags'])))
                    : [],
            ];
        }

        return $normalized;
    }

    private function resolveNextRecipeCode(string $cooperativeId, ?string $requestedCode): string
    {
        $clean = $requestedCode ? strtoupper(trim($requestedCode)) : '';
        if ($clean !== '') {
            $exists = TankMixRecipeModel::withoutTenantScope()
                ->withTrashed()
                ->where('cooperative_id', $cooperativeId)
                ->where('recipe_code', $clean)
                ->exists();
            if ($exists) {
                throw new DomainException(
                    "Mã công thức '{$clean}' đã tồn tại trong Hợp tác xã.",
                    'ERR_RECIPE_CODE_DUPLICATE',
                    ['recipe_code' => $clean],
                    422
                );
            }

            return $clean;
        }

        $count = TankMixRecipeModel::withoutTenantScope()
            ->withTrashed()
            ->where('cooperative_id', $cooperativeId)
            ->count();

        for ($n = $count + 1; $n <= $count + 100; $n++) {
            $candidate = sprintf('CT-PHA-%02d', $n);
            $exists = TankMixRecipeModel::withoutTenantScope()
                ->withTrashed()
                ->where('cooperative_id', $cooperativeId)
                ->where('recipe_code', $candidate)
                ->exists();
            if (!$exists) {
                return $candidate;
            }
        }

        return 'CT-PHA-'.strtoupper(Str::random(5));
    }

    /**
     * Re-evaluates saved recipe items against today's active circular to detect newly banned chemicals or conflicts.
     *
     * @param  array<string, mixed>|null  $precomputedEval
     */
    private function attachLiveCompliance(
        TankMixRecipeModel $recipe,
        string $cooperativeId,
        ?array $precomputedEval = null
    ): TankMixRecipeModel {
        $eval = $precomputedEval ?? $this->compatibilityService->evaluate(
            items: is_array($recipe->items) ? $recipe->items : [],
            plotId: null,
            activityDate: now()->toDateString(),
            cooperativeId: $cooperativeId,
            activityType: 'SPRAYING'
        );

        $liveSeverity = (string) ($eval['overall_severity'] ?? CompatibilitySeverity::SAFE->value);
        $complianceStatus = match ($liveSeverity) {
            CompatibilitySeverity::PROHIBITED->value => 'BLOCKED_BY_CIRCULAR',
            CompatibilitySeverity::CRITICAL_CONFLICT->value => 'NEEDS_REVIEW',
            default => 'VALID',
        };

        $recipe->setAttribute('live_compliance_status', $complianceStatus);
        $recipe->setAttribute('live_severity', $liveSeverity);
        $recipe->setAttribute('live_max_phi_days', (int) ($eval['max_phi_days'] ?? $recipe->max_phi_days));
        $recipe->setAttribute('live_warnings_count', count($eval['warnings'] ?? []));
        $recipe->setAttribute('live_catalog_version_code', $eval['catalog_version']['version_code'] ?? null);
        $recipe->setAttribute('live_block_reason', $complianceStatus !== 'VALID' ? ($eval['warnings'][0]['reason'] ?? null) : null);

        return $recipe;
    }
}
