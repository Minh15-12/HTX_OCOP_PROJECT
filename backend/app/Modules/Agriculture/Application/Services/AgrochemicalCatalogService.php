<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Constants\ProhibitedPesticides;
use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Support\AgrochemicalCacheKeys;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\TankMixCompatibilityRuleModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Inventory\Application\Jobs\ScanInventoryRegulatoryJob;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

/**
 * Manages the Versioned Agrochemical Knowledge Base (National Circulars + Cooperative Dictionaries)
 * and provides time-accurate ingredient lookup, diff previews, zero-downtime circular publishing,
 * and human-in-the-loop promotion of newly encountered market pesticides.
 */
class AgrochemicalCatalogService
{
    public function __construct(
        private readonly AuditService $auditService
    ) {}

    public function listVersions(): Collection
    {
        if (!Schema::hasTable('pesticide_catalog_versions')) {
            return collect();
        }

        return PesticideCatalogVersionModel::withCount([
            'ingredients as allowed_count' => fn ($q) => $q->where('regulatory_status', 'ALLOWED'),
            'ingredients as banned_count' => fn ($q) => $q->where('regulatory_status', 'BANNED'),
            'ingredients as restricted_count' => fn ($q) => $q->where('regulatory_status', 'RESTRICTED'),
        ])
            ->orderByDesc('effective_from')
            ->orderByDesc('created_at')
            ->get();
    }

    public function resolveVersionForDate(?Carbon $date = null): ?PesticideCatalogVersionModel
    {
        if (!Schema::hasTable('pesticide_catalog_versions')) {
            return null;
        }

        $targetDate = ($date ?: now())->toDateString();

        $matched = PesticideCatalogVersionModel::whereIn('status', ['PUBLISHED', 'RETIRED'])
            ->where(function ($q) use ($targetDate) {
                $q->whereNull('effective_from')->orWhereDate('effective_from', '<=', $targetDate);
            })
            ->where(function ($q) use ($targetDate) {
                $q->whereNull('effective_to')->orWhereDate('effective_to', '>=', $targetDate);
            })
            ->orderByRaw("CASE WHEN status = 'PUBLISHED' THEN 0 ELSE 1 END")
            ->orderByDesc('effective_from')
            ->first();

        if ($matched) {
            return $matched;
        }

        return PesticideCatalogVersionModel::where('status', 'PUBLISHED')
            ->orderByDesc('effective_from')
            ->first()
            ?: PesticideCatalogVersionModel::whereIn('status', ['PUBLISHED', 'RETIRED'])
                ->orderBy('effective_from')
                ->first();
    }

    public function getIngredientsForDate(?Carbon $date = null, ?string $cooperativeId = null, ?string $statusFilter = null): Collection
    {
        if (!Schema::hasTable('pesticide_active_ingredients')) {
            return collect();
        }

        $version = $this->resolveVersionForDate($date);
        if (!$version) {
            return collect();
        }

        $query = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)
            ->forCooperative($cooperativeId)
            ->where('is_active', true);

        if ($statusFilter) {
            $query->where('regulatory_status', $statusFilter);
        }

        return $query->orderByRaw("CASE WHEN regulatory_status = 'BANNED' THEN 1 ELSE 0 END")
            ->orderBy('canonical_name')
            ->get();
    }

    /**
     * Detect if a raw text matches any BANNED active ingredient under the circular active on $date.
     * Falls back to ProhibitedPesticides constant if catalog tables are empty in isolated unit tests.
     */
    public function detectBannedIngredient(?string $rawText, ?Carbon $date = null, ?string $cooperativeId = null): ?array
    {
        if (!$rawText || trim($rawText) === '') {
            return null;
        }

        $normalized = mb_strtolower(trim($rawText));
        $version = $this->resolveVersionForDate($date);

        if ($version) {
            $bannedItems = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)
                ->forCooperative($cooperativeId)
                ->where('regulatory_status', 'BANNED')
                ->where('is_active', true)
                ->get();

            if ($bannedItems->isNotEmpty()) {
                foreach ($bannedItems as $item) {
                    $terms = array_unique(array_filter(array_merge(
                        [$item->normalized_name, mb_strtolower($item->canonical_name)],
                        is_array($item->aliases) ? $item->aliases : []
                    )));

                    foreach ($terms as $term) {
                        $needle = mb_strtolower(trim((string) $term));
                        if ($needle !== '' && str_contains($normalized, $needle)) {
                            return [
                                'ingredient_id' => $item->id,
                                'canonical_name' => $item->canonical_name,
                                'matched_term' => $needle,
                                'version_code' => $version->version_code,
                                'legal_document_no' => $version->legal_document_no ?: $version->version_code,
                            ];
                        }
                    }
                }

                return null;
            }
        }

        $fallbackMatch = ProhibitedPesticides::detectMatch($rawText);
        if ($fallbackMatch) {
            return [
                'ingredient_id' => null,
                'canonical_name' => $fallbackMatch,
                'matched_term' => mb_strtolower($fallbackMatch),
                'version_code' => 'TT75-2025-FALLBACK',
                'legal_document_no' => 'Thông tư 75/2025/TT-BNNMT',
            ];
        }

        return null;
    }

    /**
     * Find an active ingredient record matching a material name or active ingredient string.
     */
    public function matchIngredient(?string $queryText, ?Carbon $date = null, ?string $cooperativeId = null): ?PesticideActiveIngredientModel
    {
        if (!$queryText || trim($queryText) === '') {
            return null;
        }

        $clean = mb_strtolower(trim($queryText));
        $ingredients = $this->getIngredientsForDate($date, $cooperativeId);

        // Pass 1: exact canonical/normalized match
        foreach ($ingredients as $ing) {
            if ($ing->normalized_name === $clean || mb_strtolower($ing->canonical_name) === $clean) {
                return $ing;
            }
        }

        // Pass 2: substring / alias match (preferring cooperative override if equal)
        $ordered = $ingredients->sortByDesc(fn ($i) => $i->cooperative_id ? 1 : 0);
        foreach ($ordered as $ing) {
            $terms = array_unique(array_filter(array_merge(
                [$ing->normalized_name, mb_strtolower($ing->canonical_name)],
                is_array($ing->aliases) ? $ing->aliases : []
            )));

            foreach ($terms as $term) {
                $t = mb_strtolower(trim((string) $term));
                if ($t !== '' && (str_contains($clean, $t) || str_contains($t, $clean))) {
                    return $ing;
                }
            }
        }

        return null;
    }

    /**
     * Preview impact of an incoming circular payload against the currently published version
     * and the tenant's warehouse materials.
     */
    public function previewImport(array $rows, ?string $cooperativeId = null): array
    {
        $currentVersion = $this->resolveVersionForDate(now());
        $currentMap = collect();
        if ($currentVersion) {
            $currentMap = PesticideActiveIngredientModel::where('catalog_version_id', $currentVersion->id)
                ->whereNull('cooperative_id')
                ->get()
                ->keyBy('normalized_name');
        }

        $addedAllowed = [];
        $addedBanned = [];
        $newlyBannedFromAllowed = [];
        $updatedCount = 0;
        $incomingNorms = [];

        foreach ($rows as $row) {
            $canonical = trim((string) ($row['canonical_name'] ?? $row['name'] ?? ''));
            if ($canonical === '') {
                continue;
            }
            $norm = mb_strtolower($canonical);
            $incomingNorms[$norm] = true;
            $status = strtoupper(trim((string) ($row['regulatory_status'] ?? 'ALLOWED')));

            $existing = $currentMap->get($norm);
            if (!$existing) {
                if ($status === 'BANNED') {
                    $addedBanned[] = $canonical;
                } else {
                    $addedAllowed[] = $canonical;
                }
            } else {
                if ($existing->regulatory_status !== 'BANNED' && $status === 'BANNED') {
                    $newlyBannedFromAllowed[] = $canonical;
                }
                $updatedCount++;
            }
        }

        $bannedTerms = array_values(array_unique(array_merge($addedBanned, $newlyBannedFromAllowed)));
        $affectedMaterials = [];
        $affectedByTerm = [];

        if (!empty($bannedTerms)) {
            $matQuery = MaterialModel::withoutTenantScope();
            if ($cooperativeId) {
                $matQuery->where('cooperative_id', $cooperativeId);
            }
            foreach ($matQuery->get() as $mat) {
                $safety = is_array($mat->safety_information) ? $mat->safety_information : [];
                $haystack = mb_strtolower($mat->name.' '.($safety['active_ingredient'] ?? ''));
                foreach ($bannedTerms as $term) {
                    if (str_contains($haystack, mb_strtolower($term))) {
                        $affectedMaterials[] = [
                            'id' => $mat->id,
                            'cooperative_id' => $mat->cooperative_id,
                            'sku' => $mat->sku,
                            'name' => $mat->name,
                            'matched_banned_ingredient' => $term,
                        ];
                        $affectedByTerm[$term] = ($affectedByTerm[$term] ?? 0) + 1;
                        break;
                    }
                }
            }
        }

        $newlyBannedDetailed = array_map(
            fn (string $name) => [
                'canonical_name' => $name,
                'affected_materials_count' => $affectedByTerm[$name] ?? 0,
            ],
            $bannedTerms
        );

        return [
            'base_version' => $currentVersion ? [
                'id' => $currentVersion->id,
                'version_code' => $currentVersion->version_code,
                'legal_document_no' => $currentVersion->legal_document_no,
            ] : null,
            'current_version_code' => $currentVersion?->version_code,
            'total_incoming' => count($incomingNorms),
            'new_additions_count' => count($addedAllowed) + count($addedBanned),
            'added_allowed_count' => count($addedAllowed),
            'added_allowed' => $addedAllowed,
            'added_banned_count' => count($addedBanned),
            'added_banned' => $addedBanned,
            'newly_banned_from_allowed_count' => count($newlyBannedFromAllowed),
            'newly_banned_from_allowed' => $newlyBannedFromAllowed,
            'newly_banned' => $newlyBannedDetailed,
            'updated_count' => $updatedCount,
            'affected_materials_count' => count($affectedMaterials),
            'affected_materials' => $affectedMaterials,
        ];
    }

    public function getIngredientsForVersion(
        string $versionId,
        ?string $cooperativeId = null,
        ?string $statusFilter = null,
        bool $allowUnpublished = false
    ): array {
        if (!Schema::hasTable('pesticide_catalog_versions') || !Schema::hasTable('pesticide_active_ingredients')) {
            return ['version' => null, 'ingredients' => collect()];
        }

        $version = PesticideCatalogVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản danh mục nông dược không tồn tại.', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        if (!$allowUnpublished && !in_array($version->status, ['PUBLISHED', 'RETIRED'], true)) {
            throw new DomainException(
                'Bạn không có quyền xem chi tiết phiên bản Thông tư chưa ban hành (DRAFT/SCHEDULED).',
                'FORBIDDEN_UNPUBLISHED_VERSION',
                null,
                403
            );
        }

        $query = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)
            ->forCooperative($cooperativeId)
            ->where('is_active', true);

        if ($statusFilter) {
            $query->where('regulatory_status', $statusFilter);
        }

        $ingredients = $query->orderByRaw("CASE WHEN regulatory_status = 'BANNED' THEN 1 ELSE 0 END")
            ->orderBy('canonical_name')
            ->get();

        return [
            'version' => $version,
            'ingredients' => $ingredients,
        ];
    }

    public function createDraftVersionWithIngredients(array $payload, array $rows = [], ?string $actorId = null): PesticideCatalogVersionModel
    {
        $versionCode = trim((string) $payload['version_code']);
        if (PesticideCatalogVersionModel::where('version_code', $versionCode)->exists()) {
            throw new DomainException("Mã phiên bản danh mục [{$versionCode}] đã tồn tại.", 'DUPLICATE_VERSION_CODE', null, 409);
        }

        $inheritCurrent = !empty($payload['inherit_current']);
        $currentPublished = $this->resolveVersionForDate(now());

        if (!$inheritCurrent && $currentPublished && empty($payload['confirm_zero_banned'])) {
            $currentBannedCount = PesticideActiveIngredientModel::where('catalog_version_id', $currentPublished->id)
                ->whereNull('cooperative_id')
                ->where('regulatory_status', 'BANNED')
                ->count();
            $incomingBannedCount = collect($rows)->filter(
                fn ($r) => strtoupper(trim((string) ($r['regulatory_status'] ?? ''))) === 'BANNED'
            )->count();

            if ($currentBannedCount > 0 && $incomingBannedCount === 0) {
                throw new DomainException(
                    "Cảnh báo an toàn: Phiên bản hiện hành đang có {$currentBannedCount} hoạt chất CẤM nhưng bản mới (không kế thừa) có 0 hoạt chất CẤM. Hãy bật 'Kế thừa phiên bản hiện hành' hoặc xác nhận rõ trước khi lưu.",
                    'ERR_CATALOG_ZERO_BANNED_UNCONFIRMED',
                    ['current_banned_count' => $currentBannedCount],
                    422
                );
            }
        }

        $requestedStatus = strtoupper(trim((string) ($payload['status'] ?? '')));
        $initialStatus = ($requestedStatus === 'SCHEDULED' || !empty($payload['schedule_auto_publish']))
            ? 'SCHEDULED'
            : 'DRAFT';

        $sourceMetadata = is_array($payload['source_metadata'] ?? null) ? $payload['source_metadata'] : [];
        if (!empty($payload['source_url'])) {
            $sourceMetadata['source_url'] = trim((string) $payload['source_url']);
        }

        return DB::transaction(function () use ($payload, $rows, $versionCode, $actorId, $inheritCurrent, $currentPublished, $initialStatus, $sourceMetadata): PesticideCatalogVersionModel {
            $version = PesticideCatalogVersionModel::create([
                'id' => (string) Str::uuid(),
                'version_code' => $versionCode,
                'legal_document_no' => $payload['legal_document_no'] ?? $versionCode,
                'name' => $payload['name'],
                'effective_from' => $payload['effective_from'] ?? now()->toDateString(),
                'effective_to' => $payload['effective_to'] ?? null,
                'status' => $initialStatus,
                'source_metadata' => !empty($sourceMetadata) ? $sourceMetadata : null,
            ]);

            // Inherit national ingredients from latest published version if requested
            if ($inheritCurrent && $currentPublished) {
                $baseItems = PesticideActiveIngredientModel::where('catalog_version_id', $currentPublished->id)
                    ->whereNull('cooperative_id')
                    ->get();
                foreach ($baseItems as $base) {
                    PesticideActiveIngredientModel::create([
                        'id' => (string) Str::uuid(),
                        'catalog_version_id' => $version->id,
                        'cooperative_id' => null,
                        'canonical_name' => $base->canonical_name,
                        'normalized_name' => $base->normalized_name,
                        'aliases' => $base->aliases,
                        'regulatory_status' => $base->regulatory_status,
                        'category' => $base->category,
                        'resistance_group' => $base->resistance_group,
                        'formulation' => $base->formulation,
                        'compatibility_tags' => $base->compatibility_tags,
                        'default_phi_days' => $base->default_phi_days,
                        'recommended_dose_min' => $base->recommended_dose_min,
                        'recommended_dose_max' => $base->recommended_dose_max,
                        'dose_unit' => $base->dose_unit,
                        'mrl_limits' => $base->mrl_limits,
                        'crop_scopes' => $base->crop_scopes,
                        'safety_notes' => $base->safety_notes,
                        'is_active' => $base->is_active,
                    ]);
                }
            }

            foreach ($rows as $row) {
                $canonical = trim((string) ($row['canonical_name'] ?? $row['name'] ?? ''));
                if ($canonical === '') {
                    continue;
                }
                $norm = mb_strtolower($canonical);
                $existing = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)
                    ->whereNull('cooperative_id')
                    ->where('normalized_name', $norm)
                    ->first();

                $attrs = [
                    'canonical_name' => $canonical,
                    'normalized_name' => $norm,
                    'aliases' => $row['aliases'] ?? [$norm],
                    'regulatory_status' => strtoupper(trim((string) ($row['regulatory_status'] ?? 'ALLOWED'))),
                    'category' => strtoupper(trim((string) ($row['category'] ?? 'CHEMICAL'))),
                    'resistance_group' => $row['resistance_group'] ?? null,
                    'formulation' => $row['formulation'] ?? null,
                    'compatibility_tags' => $row['compatibility_tags'] ?? [],
                    'default_phi_days' => (int) ($row['default_phi_days'] ?? 0),
                    'recommended_dose_min' => isset($row['recommended_dose_min']) ? (float) $row['recommended_dose_min'] : null,
                    'recommended_dose_max' => isset($row['recommended_dose_max']) ? (float) $row['recommended_dose_max'] : null,
                    'dose_unit' => $row['dose_unit'] ?? null,
                    'mrl_limits' => $row['mrl_limits'] ?? null,
                    'crop_scopes' => $row['crop_scopes'] ?? null,
                    'safety_notes' => $row['safety_notes'] ?? null,
                    'is_active' => true,
                ];

                if ($existing) {
                    $existing->update($attrs);
                } else {
                    PesticideActiveIngredientModel::create(array_merge($attrs, [
                        'id' => (string) Str::uuid(),
                        'catalog_version_id' => $version->id,
                        'cooperative_id' => null,
                    ]));
                }
            }

            $this->auditService->log(
                action: 'AGROCHEM_CATALOG_DRAFT_CREATED',
                entityType: 'PesticideCatalogVersion',
                entityId: $version->id,
                after: [
                    'version_code' => $version->version_code,
                    'status' => $version->status,
                    'rows_imported' => count($rows),
                    'inherit_current' => $inheritCurrent,
                ],
                actorId: $actorId
            );

            return $version->loadCount([
                'ingredients',
                'ingredients as allowed_count' => fn ($q) => $q->where('regulatory_status', 'ALLOWED'),
                'ingredients as banned_count' => fn ($q) => $q->where('regulatory_status', 'BANNED'),
                'ingredients as restricted_count' => fn ($q) => $q->where('regulatory_status', 'RESTRICTED'),
            ]);
        });
    }

    public function updateDraftOrScheduledVersion(string $versionId, array $data, ?string $actorId = null): PesticideCatalogVersionModel
    {
        $version = PesticideCatalogVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản danh mục nông dược không tồn tại.', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        if (!in_array($version->status, ['DRAFT', 'SCHEDULED'], true)) {
            throw new DomainException(
                'Không thể chỉnh sửa phiên bản Thông tư đã ban hành (PUBLISHED) hoặc đã lưu trữ lịch sử (RETIRED).',
                'ERR_CATALOG_VERSION_IMMUTABLE',
                ['status' => $version->status],
                422
            );
        }

        $before = $version->toArray();
        $updates = [];

        if (array_key_exists('name', $data)) {
            $updates['name'] = trim((string) $data['name']);
        }
        if (array_key_exists('legal_document_no', $data)) {
            $updates['legal_document_no'] = $data['legal_document_no'] !== null ? trim((string) $data['legal_document_no']) : null;
        }
        if (array_key_exists('effective_from', $data)) {
            $updates['effective_from'] = $data['effective_from'];
        }
        if (array_key_exists('effective_to', $data)) {
            $updates['effective_to'] = $data['effective_to'];
        }
        if (array_key_exists('status', $data)) {
            $nextStatus = strtoupper(trim((string) $data['status']));
            if (in_array($nextStatus, ['DRAFT', 'SCHEDULED'], true)) {
                $updates['status'] = $nextStatus;
            }
        }
        if (array_key_exists('source_url', $data) || array_key_exists('source_metadata', $data)) {
            $meta = is_array($version->source_metadata) ? $version->source_metadata : [];
            if (isset($data['source_metadata']) && is_array($data['source_metadata'])) {
                $meta = array_merge($meta, $data['source_metadata']);
            }
            if (array_key_exists('source_url', $data)) {
                $url = trim((string) ($data['source_url'] ?? ''));
                if ($url === '') {
                    unset($meta['source_url']);
                } else {
                    $meta['source_url'] = $url;
                }
            }
            $updates['source_metadata'] = !empty($meta) ? $meta : null;
        }

        if (!empty($updates)) {
            DB::transaction(function () use ($version, $updates, $before, $actorId): void {
                $version->update($updates);
                $this->auditService->log(
                    action: 'AGROCHEM_CATALOG_VERSION_UPDATED',
                    entityType: 'PesticideCatalogVersion',
                    entityId: $version->id,
                    before: $before,
                    after: $version->fresh()->toArray(),
                    actorId: $actorId
                );
            });
        }

        return $version->fresh()->loadCount([
            'ingredients as allowed_count' => fn ($q) => $q->where('regulatory_status', 'ALLOWED'),
            'ingredients as banned_count' => fn ($q) => $q->where('regulatory_status', 'BANNED'),
            'ingredients as restricted_count' => fn ($q) => $q->where('regulatory_status', 'RESTRICTED'),
        ]);
    }

    public function deleteDraftVersion(string $versionId, ?string $actorId = null): array
    {
        $version = PesticideCatalogVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản danh mục nông dược không tồn tại.', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        if ($version->status !== 'DRAFT') {
            throw new DomainException(
                'Chỉ được xóa phiên bản ở trạng thái Bản nháp (DRAFT). Với phiên bản SCHEDULED hãy hủy hẹn lịch về DRAFT trước; phiên bản PUBLISHED/RETIRED không thể xóa.',
                'ERR_CATALOG_VERSION_NOT_DRAFT',
                ['status' => $version->status],
                422
            );
        }

        if (
            Schema::hasTable('farming_logs')
            && Schema::hasColumn('farming_logs', 'catalog_version_id')
            && DB::table('farming_logs')->where('catalog_version_id', $version->id)->exists()
        ) {
            throw new DomainException(
                'Không thể xóa phiên bản này vì đã có Nhật ký canh tác tham chiếu.',
                'ERR_CATALOG_VERSION_IN_USE',
                null,
                422
            );
        }

        $snapshot = $version->toArray();
        DB::transaction(function () use ($version, $snapshot, $actorId): void {
            $version->delete();
            $this->auditService->log(
                action: 'AGROCHEM_CATALOG_DRAFT_DELETED',
                entityType: 'PesticideCatalogVersion',
                entityId: $snapshot['id'],
                before: $snapshot,
                actorId: $actorId
            );
        });

        return [
            'id' => $snapshot['id'],
            'version_code' => $snapshot['version_code'],
            'deleted' => true,
        ];
    }

    public function upsertDraftVersionIngredient(string $versionId, array $data, ?string $actorId = null): PesticideActiveIngredientModel
    {
        $version = PesticideCatalogVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản danh mục nông dược không tồn tại.', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        if ($version->status !== 'DRAFT') {
            throw new DomainException(
                'Chỉ được thêm hoặc chỉnh sửa hoạt chất trong phiên bản ở trạng thái Bản nháp (DRAFT).',
                'ERR_CATALOG_VERSION_IMMUTABLE',
                ['status' => $version->status],
                422
            );
        }

        $canonical = trim((string) $data['canonical_name']);
        $norm = mb_strtolower($canonical);
        $aliases = array_values(array_unique(array_filter(array_map(
            fn ($a) => mb_strtolower(trim((string) $a)),
            is_array($data['aliases'] ?? null) ? $data['aliases'] : [$norm]
        ))));
        if (empty($aliases)) {
            $aliases = [$norm];
        }

        $attrs = [
            'canonical_name' => $canonical,
            'normalized_name' => $norm,
            'aliases' => $aliases,
            'regulatory_status' => strtoupper(trim((string) $data['regulatory_status'])),
            'category' => strtoupper(trim((string) ($data['category'] ?? 'CHEMICAL'))),
            'resistance_group' => !empty($data['resistance_group']) ? trim((string) $data['resistance_group']) : null,
            'formulation' => !empty($data['formulation']) ? strtoupper(trim((string) $data['formulation'])) : null,
            'compatibility_tags' => array_values(array_unique(array_filter(array_map(
                fn ($t) => strtoupper(trim((string) $t)),
                is_array($data['compatibility_tags'] ?? null) ? $data['compatibility_tags'] : []
            )))),
            'default_phi_days' => max(0, (int) ($data['default_phi_days'] ?? 0)),
            'recommended_dose_min' => isset($data['recommended_dose_min']) && $data['recommended_dose_min'] !== '' ? (float) $data['recommended_dose_min'] : null,
            'recommended_dose_max' => isset($data['recommended_dose_max']) && $data['recommended_dose_max'] !== '' ? (float) $data['recommended_dose_max'] : null,
            'dose_unit' => !empty($data['dose_unit']) ? trim((string) $data['dose_unit']) : null,
            'crop_scopes' => is_array($data['crop_scopes'] ?? null) ? array_values(array_filter($data['crop_scopes'])) : null,
            'mrl_limits' => is_array($data['mrl_limits'] ?? null) ? $data['mrl_limits'] : null,
            'safety_notes' => isset($data['safety_notes']) ? trim((string) $data['safety_notes']) : null,
            'is_active' => true,
        ];

        return DB::transaction(function () use ($version, $data, $norm, $attrs, $actorId): PesticideActiveIngredientModel {
            $existing = null;
            if (!empty($data['ingredient_id'])) {
                $existing = PesticideActiveIngredientModel::where('id', $data['ingredient_id'])
                    ->where('catalog_version_id', $version->id)
                    ->whereNull('cooperative_id')
                    ->first();
            }
            if (!$existing) {
                $existing = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)
                    ->whereNull('cooperative_id')
                    ->where('normalized_name', $norm)
                    ->first();
            }

            if ($existing) {
                $before = $existing->toArray();
                $existing->update($attrs);
                $saved = $existing->fresh();
                $this->auditService->log(
                    action: 'AGROCHEM_DRAFT_INGREDIENT_UPDATED',
                    entityType: 'PesticideActiveIngredient',
                    entityId: $saved->id,
                    before: $before,
                    after: $saved->toArray(),
                    actorId: $actorId
                );

                return $saved;
            }

            $saved = PesticideActiveIngredientModel::create(array_merge($attrs, [
                'id' => (string) Str::uuid(),
                'catalog_version_id' => $version->id,
                'cooperative_id' => null,
            ]));

            $this->auditService->log(
                action: 'AGROCHEM_DRAFT_INGREDIENT_ADDED',
                entityType: 'PesticideActiveIngredient',
                entityId: $saved->id,
                after: $saved->toArray(),
                actorId: $actorId
            );

            return $saved;
        });
    }

    public function deleteDraftVersionIngredient(string $versionId, string $ingredientId, ?string $actorId = null): array
    {
        $version = PesticideCatalogVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản danh mục nông dược không tồn tại.', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        if ($version->status !== 'DRAFT') {
            throw new DomainException(
                'Chỉ được gỡ hoạt chất khỏi phiên bản ở trạng thái Bản nháp (DRAFT).',
                'ERR_CATALOG_VERSION_IMMUTABLE',
                ['status' => $version->status],
                422
            );
        }

        $ingredient = PesticideActiveIngredientModel::where('id', $ingredientId)
            ->where('catalog_version_id', $version->id)
            ->whereNull('cooperative_id')
            ->first();

        if (!$ingredient) {
            throw new DomainException('Không tìm thấy hoạt chất trong bản nháp Thông tư này.', 'INGREDIENT_NOT_FOUND', null, 404);
        }

        $snapshot = $ingredient->toArray();
        DB::transaction(function () use ($ingredient, $snapshot, $actorId): void {
            $ingredient->delete();
            $this->auditService->log(
                action: 'AGROCHEM_DRAFT_INGREDIENT_DELETED',
                entityType: 'PesticideActiveIngredient',
                entityId: $snapshot['id'],
                before: $snapshot,
                actorId: $actorId
            );
        });

        return [
            'id' => $snapshot['id'],
            'canonical_name' => $snapshot['canonical_name'],
            'deleted' => true,
        ];
    }

    /**
     * Attach an official circular source document (PDF/DOCX) to a catalog version on MinIO/local storage
     * with MalwareScanGuard verification, SHA-256 checksum, and audit trail.
     */
    public function attachVersionDocument(string $versionId, UploadedFile $file, ?string $actorId = null): PesticideCatalogVersionModel
    {
        $version = PesticideCatalogVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản danh mục nông dược không tồn tại.', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        if ($version->status === 'RETIRED') {
            throw new DomainException(
                'Không thể thay đổi tệp đính kèm trên phiên bản Thông tư đã lưu trữ lịch sử (RETIRED).',
                'ERR_CATALOG_VERSION_IMMUTABLE',
                ['status' => $version->status],
                422
            );
        }

        $binary = (string) file_get_contents($file->getRealPath());
        if ($binary === '') {
            throw new DomainException('Tệp Thông tư tải lên rỗng hoặc không đọc được.', 'EMPTY_UPLOAD_FILE', null, 422);
        }

        $originalName = preg_replace('/[\r\n\x00-\x1F"]+/', '_', (string) $file->getClientOriginalName()) ?: 'thong-tu-bvtv.pdf';

        app(MalwareScanGuard::class)->assertBinaryClean(
            binary: $binary,
            cooperativeId: null,
            context: 'AgrochemicalCatalogVersionDocument',
            entityId: $version->id,
            fileName: $originalName
        );

        $mimeType = (string) ($file->getMimeType() ?: 'application/pdf');
        $ext = match ($mimeType) {
            'application/msword' => 'doc',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
            default => 'pdf',
        };

        $sha256 = hash('sha256', $binary);
        $safeCode = preg_replace('/[^A-Za-z0-9_-]+/', '_', (string) $version->version_code) ?: 'circular';
        $storagePath = "agrochemical-circulars/{$safeCode}/".Str::uuid().".{$ext}";
        $preferredDisk = (string) config('filesystems.evidence_disk', 'local');
        $usedDisk = $this->writeCircularFileWithFallback($preferredDisk, $storagePath, $binary);

        $meta = is_array($version->source_metadata) ? $version->source_metadata : [];
        $beforeDoc = $meta['source_document'] ?? null;
        $newDoc = [
            'storage_disk' => $usedDisk,
            'storage_path' => $storagePath,
            'original_name' => $originalName,
            'mime_type' => $mimeType,
            'size_bytes' => strlen($binary),
            'sha256_hash' => $sha256,
            'uploaded_by' => $actorId,
            'uploaded_at' => now()->toIso8601String(),
        ];
        $meta['source_document'] = $newDoc;

        DB::transaction(function () use ($version, $meta, $beforeDoc, $newDoc, $actorId): void {
            $version->update(['source_metadata' => $meta]);
            $this->auditService->log(
                action: 'AGROCHEM_CATALOG_DOCUMENT_ATTACHED',
                entityType: 'PesticideCatalogVersion',
                entityId: $version->id,
                before: $beforeDoc ? ['sha256_hash' => $beforeDoc['sha256_hash'] ?? null, 'original_name' => $beforeDoc['original_name'] ?? null] : null,
                after: [
                    'version_code' => $version->version_code,
                    'original_name' => $newDoc['original_name'],
                    'sha256_hash' => $newDoc['sha256_hash'],
                    'size_bytes' => $newDoc['size_bytes'],
                    'storage_disk' => $newDoc['storage_disk'],
                ],
                actorId: $actorId
            );
        });

        return $version->fresh()->loadCount([
            'ingredients as allowed_count' => fn ($q) => $q->where('regulatory_status', 'ALLOWED'),
            'ingredients as banned_count' => fn ($q) => $q->where('regulatory_status', 'BANNED'),
            'ingredients as restricted_count' => fn ($q) => $q->where('regulatory_status', 'RESTRICTED'),
        ]);
    }

    /**
     * Stream an attached official circular document after authorization and SHA-256 integrity verification.
     */
    public function streamVersionDocument(string $versionId, bool $allowUnpublished = false)
    {
        $version = PesticideCatalogVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản danh mục nông dược không tồn tại.', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        if (!$allowUnpublished && !in_array($version->status, ['PUBLISHED', 'RETIRED'], true)) {
            throw new DomainException(
                'Bạn không có quyền tải tệp đính kèm của phiên bản Thông tư chưa ban hành.',
                'FORBIDDEN_UNPUBLISHED_VERSION',
                null,
                403
            );
        }

        $meta = is_array($version->source_metadata) ? $version->source_metadata : [];
        $doc = $meta['source_document'] ?? null;
        if (!is_array($doc) || empty($doc['storage_path'])) {
            throw new DomainException('Phiên bản Thông tư này chưa có tệp văn bản gốc đính kèm.', 'DOCUMENT_NOT_FOUND', null, 404);
        }

        $path = (string) $doc['storage_path'];
        if (str_contains($path, '..') || str_starts_with($path, '/') || str_starts_with($path, '\\')) {
            throw new DomainException('Đường dẫn tệp Thông tư không hợp lệ.', 'INVALID_FILE_REFERENCE', null, 400);
        }

        $disk = (string) ($doc['storage_disk'] ?? config('filesystems.evidence_disk', 'local'));
        if (!Storage::disk($disk)->exists($path)) {
            if ($disk !== 'local' && Storage::disk('local')->exists($path)) {
                $disk = 'local';
            } else {
                throw new DomainException('Tệp văn bản Thông tư vật lý không tồn tại trên kho lưu trữ.', 'FILE_NOT_FOUND', null, 404);
            }
        }

        if (!empty($doc['sha256_hash']) && preg_match('/^[a-f0-9]{64}$/i', (string) $doc['sha256_hash']) === 1) {
            $bytes = (string) Storage::disk($disk)->get($path);
            if (!hash_equals(strtolower((string) $doc['sha256_hash']), hash('sha256', $bytes))) {
                throw new DomainException(
                    'Tệp Thông tư gốc không khớp mã băm toàn vẹn SHA-256.',
                    'DOCUMENT_CHECKSUM_MISMATCH',
                    null,
                    409
                );
            }
        }

        $safeName = preg_replace('/[\r\n\x00-\x1F"]+/', '_', (string) ($doc['original_name'] ?? basename($path))) ?: 'thong-tu-bvtv.pdf';

        return Storage::disk($disk)->response(
            $path,
            $safeName,
            [
                'Content-Type' => (string) ($doc['mime_type'] ?? 'application/pdf'),
                'X-Content-Type-Options' => 'nosniff',
                'Cache-Control' => 'private, max-age=3600',
            ]
        );
    }

    private function writeCircularFileWithFallback(string $preferredDisk, string $storagePath, string $binary): string
    {
        try {
            Storage::disk($preferredDisk)->put($storagePath, $binary);

            return $preferredDisk;
        } catch (\Throwable $e) {
            if ($preferredDisk !== 'local') {
                Log::warning('MinIO/S3 unavailable for agrochemical circular PDF upload; falling back to local disk.', [
                    'disk' => $preferredDisk,
                    'path' => $storagePath,
                    'error' => $e->getMessage(),
                ]);
                Storage::disk('local')->put($storagePath, $binary);

                return 'local';
            }

            throw $e;
        }
    }

    public function publishVersion(string $versionId, ?string $actorId = null): PesticideCatalogVersionModel
    {
        $version = PesticideCatalogVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản danh mục nông dược không tồn tại.', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        if ($version->status === 'RETIRED') {
            throw new DomainException('Không thể phát hành lại phiên bản danh mục đã hết hiệu lực (RETIRED).', 'CATALOG_VERSION_RETIRED', null, 422);
        }

        $published = DB::transaction(function () use ($version, $actorId): PesticideCatalogVersionModel {
            $effectiveFrom = $version->effective_from ? Carbon::parse($version->effective_from) : now()->startOfDay();
            $prevEnd = $effectiveFrom->copy()->subDay()->format('Y-m-d');

            PesticideCatalogVersionModel::where('id', '!=', $version->id)
                ->where('status', 'PUBLISHED')
                ->update([
                    'status' => 'RETIRED',
                    'effective_to' => DB::raw("COALESCE(effective_to, '{$prevEnd}')"),
                ]);

            $ingredientCount = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)->count();
            $catalogHash = hash('sha256', $version->version_code.'|'.$effectiveFrom->toDateString().'|'.$ingredientCount.'|'.now()->timestamp);

            $version->update([
                'status' => 'PUBLISHED',
                'effective_from' => $effectiveFrom->format('Y-m-d'),
                'effective_to' => null,
                'catalog_hash' => $catalogHash,
                'published_by' => $actorId,
                'published_at' => now(),
            ]);

            $this->auditService->log(
                action: 'AGROCHEM_CATALOG_PUBLISHED',
                entityType: 'PesticideCatalogVersion',
                entityId: $version->id,
                after: [
                    'version_code' => $version->version_code,
                    'effective_from' => $version->effective_from?->format('Y-m-d'),
                    'catalog_hash' => $catalogHash,
                ],
                actorId: $actorId
            );

            return $version->fresh();
        });

        AgrochemicalCacheKeys::bumpGlobalVersionHash($published->catalog_hash);
        ScanInventoryRegulatoryJob::dispatch($published->id)->onQueue('critical');

        return $published;
    }

    /**
     * Human-in-the-loop promotion: standardizes a newly encountered market pesticide
     * (or maps an existing allowed ingredient with a new trade alias) into the
     * cooperative's active dictionary and optionally creates a linked Material record.
     */
    public function promoteIngredientFromFieldLog(array $data, string $cooperativeId, ?string $actorId = null): PesticideActiveIngredientModel
    {
        $aliasesRaw = is_array($data['aliases'] ?? null) ? $data['aliases'] : [];
        $scanTerms = array_filter([
            $data['canonical_name'] ?? null,
            $data['material_name'] ?? null,
            ...$aliasesRaw,
        ]);

        foreach ($scanTerms as $term) {
            $bannedMatch = $this->detectBannedIngredient((string) $term, now(), $cooperativeId);
            if ($bannedMatch) {
                throw new DomainException(
                    "Không thể chuẩn hóa [{$term}] vì chứa hoạt chất CẤM [{$bannedMatch['canonical_name']}] theo {$bannedMatch['legal_document_no']}.",
                    'ERR_BANNED_PESTICIDE_VIOLATION',
                    null,
                    422
                );
            }
        }

        if (!empty($data['existing_ingredient_id'])) {
            $ingredient = $this->mapExistingIngredientWithAliases(
                ingredientId: (string) $data['existing_ingredient_id'],
                newAliases: $aliasesRaw,
                cooperativeId: $cooperativeId,
                actorId: $actorId
            );
            $createdMaterial = $this->ensureCooperativeMaterialForIngredient($ingredient, $data, $cooperativeId, $actorId);
            if ($createdMaterial) {
                $ingredient->setAttribute('resolved_material', $createdMaterial->only(['id', 'sku', 'name', 'unit']));
            }

            return $ingredient;
        }

        $canonical = trim((string) $data['canonical_name']);
        $norm = mb_strtolower($canonical);

        $version = $this->resolveVersionForDate(now());
        if (!$version) {
            throw new DomainException('Hệ thống chưa khởi tạo phiên bản danh mục nông dược nào.', 'CATALOG_VERSION_MISSING', null, 500);
        }

        $aliases = array_values(array_unique(array_filter(array_map(
            fn ($a) => mb_strtolower(trim((string) $a)),
            array_merge([$canonical], $aliasesRaw)
        ))));

        $ingredient = DB::transaction(function () use ($version, $cooperativeId, $canonical, $norm, $aliases, $data, $actorId): PesticideActiveIngredientModel {
            $nationalMatch = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)
                ->whereNull('cooperative_id')
                ->where('normalized_name', $norm)
                ->first();

            $requestedPhi = max(0, (int) ($data['default_phi_days'] ?? 0));
            if ($nationalMatch && $requestedPhi < (int) $nationalMatch->default_phi_days) {
                throw new DomainException(
                    "Thời gian cách ly đề xuất ({$requestedPhi} ngày) không được thấp hơn ngưỡng chuẩn quốc gia ({$nationalMatch->default_phi_days} ngày) của hoạt chất [{$nationalMatch->canonical_name}].",
                    'ERR_PHI_BELOW_NATIONAL_STANDARD',
                    ['national_min_phi' => (int) $nationalMatch->default_phi_days],
                    422
                );
            }

            $existing = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)
                ->where('cooperative_id', $cooperativeId)
                ->where('normalized_name', $norm)
                ->first();

            $regStatus = strtoupper(trim((string) ($data['regulatory_status'] ?? 'ALLOWED')));
            if (!in_array($regStatus, ['ALLOWED', 'RESTRICTED'], true)) {
                $regStatus = 'ALLOWED';
            }

            $mergedAliases = $existing && is_array($existing->aliases)
                ? array_values(array_unique(array_merge($existing->aliases, $aliases)))
                : $aliases;

            $attrs = [
                'canonical_name' => $canonical,
                'normalized_name' => $norm,
                'aliases' => $mergedAliases,
                'regulatory_status' => $regStatus,
                'category' => strtoupper((string) ($data['category'] ?? 'CHEMICAL')),
                'resistance_group' => $data['resistance_group'] ?? null,
                'formulation' => $data['formulation'] ?? null,
                'compatibility_tags' => $data['compatibility_tags'] ?? [],
                'default_phi_days' => $nationalMatch ? max($requestedPhi, (int) $nationalMatch->default_phi_days) : $requestedPhi,
                'recommended_dose_min' => isset($data['recommended_dose_min']) ? (float) $data['recommended_dose_min'] : null,
                'recommended_dose_max' => isset($data['recommended_dose_max']) ? (float) $data['recommended_dose_max'] : null,
                'dose_unit' => $data['dose_unit'] ?? null,
                'safety_notes' => $data['safety_notes'] ?? 'Chuẩn hóa từ hiện trường ICS HTX',
                'is_active' => true,
            ];

            if ($existing) {
                $existing->update($attrs);
                $saved = $existing;
            } else {
                $saved = PesticideActiveIngredientModel::create(array_merge($attrs, [
                    'id' => (string) Str::uuid(),
                    'catalog_version_id' => $version->id,
                    'cooperative_id' => $cooperativeId,
                ]));
            }

            $this->auditService->log(
                action: 'AGROCHEM_INGREDIENT_PROMOTED',
                entityType: 'PesticideActiveIngredient',
                entityId: $saved->id,
                after: $saved->toArray(),
                actorId: $actorId,
                cooperativeId: $cooperativeId
            );

            return $saved;
        });

        $createdMaterial = $this->ensureCooperativeMaterialForIngredient($ingredient, $data, $cooperativeId, $actorId);
        if ($createdMaterial) {
            $ingredient->setAttribute('resolved_material', $createdMaterial->only(['id', 'sku', 'name', 'unit']));
        }

        AgrochemicalCacheKeys::bumpTenantVersionHash($cooperativeId);

        return $ingredient;
    }

    /**
     * Map an external commercial name to an existing allowed catalog ingredient without
     * mutating global national rows (clones a cooperative override when needed).
     *
     * @param  array<int, string>  $newAliases
     */
    private function mapExistingIngredientWithAliases(
        string $ingredientId,
        array $newAliases,
        string $cooperativeId,
        ?string $actorId
    ): PesticideActiveIngredientModel {
        $target = PesticideActiveIngredientModel::find($ingredientId);
        if (!$target || ($target->cooperative_id !== null && $target->cooperative_id !== $cooperativeId)) {
            throw new DomainException(
                'Không tìm thấy hoạt chất mục tiêu trong danh mục hợp lệ của HTX.',
                'ERR_INGREDIENT_NOT_FOUND',
                ['ingredient_id' => $ingredientId],
                404
            );
        }

        if (strtoupper((string) $target->regulatory_status) === 'BANNED') {
            throw new DomainException(
                "Không thể ánh xạ vào hoạt chất CẤM [{$target->canonical_name}].",
                'ERR_BANNED_PESTICIDE_VIOLATION',
                null,
                422
            );
        }

        $cleanAliases = array_values(array_unique(array_filter(array_map(
            fn ($a) => mb_strtolower(trim((string) $a)),
            $newAliases
        ))));

        if (empty($cleanAliases)) {
            return $target;
        }

        $saved = DB::transaction(function () use ($target, $cleanAliases, $cooperativeId, $actorId): PesticideActiveIngredientModel {
            if ($target->cooperative_id === $cooperativeId) {
                $merged = array_values(array_unique(array_merge(
                    is_array($target->aliases) ? $target->aliases : [],
                    $cleanAliases
                )));
                $target->update(['aliases' => $merged]);
                $result = $target->fresh();
            } else {
                $coopOverride = PesticideActiveIngredientModel::where('catalog_version_id', $target->catalog_version_id)
                    ->where('cooperative_id', $cooperativeId)
                    ->where('normalized_name', $target->normalized_name)
                    ->first();

                $merged = array_values(array_unique(array_merge(
                    is_array($target->aliases) ? $target->aliases : [],
                    is_array($coopOverride?->aliases) ? $coopOverride->aliases : [],
                    $cleanAliases
                )));

                if ($coopOverride) {
                    $coopOverride->update(['aliases' => $merged]);
                    $result = $coopOverride->fresh();
                } else {
                    $result = PesticideActiveIngredientModel::create([
                        'id' => (string) Str::uuid(),
                        'catalog_version_id' => $target->catalog_version_id,
                        'cooperative_id' => $cooperativeId,
                        'canonical_name' => $target->canonical_name,
                        'normalized_name' => $target->normalized_name,
                        'aliases' => $merged,
                        'regulatory_status' => $target->regulatory_status,
                        'category' => $target->category,
                        'resistance_group' => $target->resistance_group,
                        'formulation' => $target->formulation,
                        'compatibility_tags' => $target->compatibility_tags ?? [],
                        'default_phi_days' => (int) $target->default_phi_days,
                        'recommended_dose_min' => $target->recommended_dose_min,
                        'recommended_dose_max' => $target->recommended_dose_max,
                        'dose_unit' => $target->dose_unit,
                        'safety_notes' => $target->safety_notes ?: 'Ánh xạ biệt danh thuốc mua ngoài HTX',
                        'is_active' => true,
                    ]);
                }
            }

            $this->auditService->log(
                action: 'AGROCHEM_INGREDIENT_ALIAS_MAPPED',
                entityType: 'PesticideActiveIngredient',
                entityId: $result->id,
                after: ['aliases' => $result->aliases],
                actorId: $actorId,
                cooperativeId: $cooperativeId
            );

            return $result;
        });

        AgrochemicalCacheKeys::bumpTenantVersionHash($cooperativeId);

        return $saved;
    }

    /**
     * Optionally register an external market product in the cooperative's Material catalog
     * linked to the promoted active ingredient (inventory starts at 0 without fake stock).
     *
     * @param  array<string, mixed>  $data
     */
    private function ensureCooperativeMaterialForIngredient(
        PesticideActiveIngredientModel $ingredient,
        array $data,
        string $cooperativeId,
        ?string $actorId
    ): ?MaterialModel {
        if (empty($data['create_material']) || !Schema::hasTable('materials')) {
            return null;
        }

        $materialName = trim((string) ($data['material_name'] ?? ''));
        if ($materialName === '') {
            return null;
        }

        $existing = MaterialModel::withoutTenantScope()
            ->where('cooperative_id', $cooperativeId)
            ->where(function ($q) use ($materialName, $data) {
                $q->whereRaw('LOWER(name) = ?', [mb_strtolower($materialName)]);
                if (!empty($data['material_sku'])) {
                    $q->orWhere('sku', strtoupper(trim((string) $data['material_sku'])));
                }
            })
            ->first();

        if ($existing) {
            if (!$existing->active_ingredient_id) {
                $existing->update(['active_ingredient_id' => $ingredient->id]);
            }

            return $existing;
        }

        $sku = !empty($data['material_sku'])
            ? strtoupper(trim((string) $data['material_sku']))
            : 'BVTV-EXT-'.strtoupper(Str::random(6));

        $material = MaterialModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperativeId,
            'sku' => $sku,
            'name' => $materialName,
            'category' => 'PESTICIDE',
            'is_durable_tool' => false,
            'unit' => trim((string) ($data['material_unit'] ?? 'Gói')),
            'status' => 'ACTIVE',
            'regulatory_status' => 'ALLOWED',
            'active_ingredient_id' => $ingredient->id,
            'safety_information' => [
                'active_ingredient' => $ingredient->canonical_name,
                'phi_days' => (int) $ingredient->default_phi_days,
                'source' => 'PROMOTED_FROM_ICS',
            ],
        ]);

        $this->auditService->log(
            action: 'MATERIAL_CREATED_FROM_ICS_PROMOTION',
            entityType: 'Material',
            entityId: $material->id,
            after: ['sku' => $material->sku, 'name' => $material->name, 'ingredient_id' => $ingredient->id],
            actorId: $actorId,
            cooperativeId: $cooperativeId
        );

        return $material;
    }

    public function listRules(?string $cooperativeId = null): Collection
    {
        if (!Schema::hasTable('tank_mix_compatibility_rules')) {
            return collect();
        }

        return TankMixCompatibilityRuleModel::forCooperative($cooperativeId)
            ->orderByDesc('is_system_locked')
            ->orderBy('severity')
            ->orderBy('rule_code')
            ->get();
    }

    public function createCustomRule(array $data, ?string $cooperativeId, ?string $actorId = null): TankMixCompatibilityRuleModel
    {
        $ruleCode = strtoupper(trim((string) ($data['rule_code'] ?? ('COOP_RULE_'.Str::random(6)))));
        $existsQuery = TankMixCompatibilityRuleModel::where('rule_code', $ruleCode);
        if ($cooperativeId) {
            $existsQuery->where('cooperative_id', $cooperativeId);
        } else {
            $existsQuery->whereNull('cooperative_id');
        }
        if ($existsQuery->exists()) {
            throw new DomainException("Mã quy tắc [{$ruleCode}] đã tồn tại.", 'DUPLICATE_RULE_CODE', null, 409);
        }

        $rule = TankMixCompatibilityRuleModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $cooperativeId,
            'rule_code' => $ruleCode,
            'match_type' => strtoupper(trim((string) $data['match_type'])),
            'left_key' => strtoupper(trim((string) $data['left_key'])),
            'right_key' => strtoupper(trim((string) $data['right_key'])),
            'window_days' => isset($data['window_days']) ? (int) $data['window_days'] : null,
            'severity' => strtoupper(trim((string) $data['severity'])),
            'reason' => trim((string) $data['reason']),
            'recommendation' => $data['recommendation'] ?? null,
            'source_reference' => $data['source_reference'] ?? 'Quy chế kỹ thuật nội bộ HTX',
            'is_active' => true,
            'is_system_locked' => $cooperativeId === null ? (bool) ($data['is_system_locked'] ?? false) : false,
        ]);

        if ($cooperativeId) {
            AgrochemicalCacheKeys::bumpTenantVersionHash($cooperativeId);
        } else {
            AgrochemicalCacheKeys::bumpGlobalVersionHash();
        }

        $this->auditService->log(
            action: 'TANK_MIX_RULE_CREATED',
            entityType: 'TankMixCompatibilityRule',
            entityId: $rule->id,
            after: $rule->toArray(),
            actorId: $actorId,
            cooperativeId: $cooperativeId
        );

        return $rule;
    }

    public function toggleRule(string $ruleId, bool $isActive, ?string $cooperativeId, bool $isGlobalAdmin = false): TankMixCompatibilityRuleModel
    {
        return $this->updateRule($ruleId, ['is_active' => $isActive], $cooperativeId, $isGlobalAdmin);
    }

    public function updateRule(
        string $ruleId,
        array $data,
        ?string $cooperativeId,
        bool $isGlobalAdmin = false,
        ?string $actorId = null
    ): TankMixCompatibilityRuleModel {
        $rule = TankMixCompatibilityRuleModel::find($ruleId);
        if (!$rule) {
            throw new DomainException('Quy tắc tương kỵ không tồn tại.', 'RULE_NOT_FOUND', null, 404);
        }

        if ($rule->cooperative_id !== null && $cooperativeId && $rule->cooperative_id !== $cooperativeId) {
            throw new DomainException('Bạn không có quyền sửa quy tắc của Hợp tác xã khác.', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        if ($rule->cooperative_id === null && !$isGlobalAdmin) {
            throw new DomainException('Chỉ Quản trị viên hệ thống mới được chỉnh sửa quy tắc tương kỵ cấp Quốc gia.', 'FORBIDDEN_SYSTEM_RULE', null, 403);
        }

        if ($rule->is_system_locked) {
            if (array_key_exists('is_active', $data) && !$data['is_active']) {
                throw new DomainException('Không thể tắt quy tắc an toàn sinh học/hóa học đã khóa hệ thống.', 'ERR_RULE_SYSTEM_LOCKED', null, 422);
            }
            if (count(array_diff(array_keys($data), ['is_active'])) > 0 && !$isGlobalAdmin) {
                throw new DomainException('Không thể sửa nội dung quy tắc an toàn đã khóa hệ thống.', 'ERR_RULE_SYSTEM_LOCKED', null, 422);
            }
        }

        $before = $rule->toArray();
        $updates = [];

        if (array_key_exists('is_active', $data)) {
            $updates['is_active'] = (bool) $data['is_active'];
        }
        if (array_key_exists('match_type', $data)) {
            $updates['match_type'] = strtoupper(trim((string) $data['match_type']));
        }
        if (array_key_exists('left_key', $data)) {
            $updates['left_key'] = strtoupper(trim((string) $data['left_key']));
        }
        if (array_key_exists('right_key', $data)) {
            $updates['right_key'] = strtoupper(trim((string) $data['right_key']));
        }
        if (array_key_exists('window_days', $data)) {
            $updates['window_days'] = $data['window_days'] !== null && $data['window_days'] !== ''
                ? (int) $data['window_days']
                : null;
        }
        if (array_key_exists('severity', $data)) {
            $updates['severity'] = strtoupper(trim((string) $data['severity']));
        }
        if (array_key_exists('reason', $data)) {
            $updates['reason'] = trim((string) $data['reason']);
        }
        if (array_key_exists('recommendation', $data)) {
            $updates['recommendation'] = $data['recommendation'] !== null ? trim((string) $data['recommendation']) : null;
        }
        if (array_key_exists('source_reference', $data)) {
            $updates['source_reference'] = $data['source_reference'] !== null ? trim((string) $data['source_reference']) : null;
        }

        if (!empty($updates)) {
            $rule->update($updates);

            if ($rule->cooperative_id) {
                AgrochemicalCacheKeys::bumpTenantVersionHash($rule->cooperative_id);
            } else {
                AgrochemicalCacheKeys::bumpGlobalVersionHash();
            }

            $this->auditService->log(
                action: 'TANK_MIX_RULE_UPDATED',
                entityType: 'TankMixCompatibilityRule',
                entityId: $rule->id,
                before: $before,
                after: $rule->fresh()->toArray(),
                actorId: $actorId,
                cooperativeId: $rule->cooperative_id
            );
        }

        return $rule->fresh();
    }

    public function getClientRulesBundle(?string $cooperativeId, ?string $dateStr = null): array
    {
        $targetDate = $dateStr ? Carbon::parse($dateStr) : now();
        $version = $this->resolveVersionForDate($targetDate);
        $versionHash = $cooperativeId
            ? AgrochemicalCacheKeys::getTenantVersionHash($cooperativeId)
            : AgrochemicalCacheKeys::getGlobalVersionHash();

        $ingredients = $this->getIngredientsForDate($targetDate, $cooperativeId);
        $rules = $this->listRules($cooperativeId)->where('is_active', true)->values();

        return [
            'version_hash' => $versionHash,
            'catalog_version' => $version ? [
                'id' => $version->id,
                'version_code' => $version->version_code,
                'legal_document_no' => $version->legal_document_no,
                'name' => $version->name,
                'effective_from' => $version->effective_from?->format('Y-m-d'),
                'status' => $version->status,
            ] : null,
            'ingredients' => $ingredients->map(fn ($i) => [
                'id' => $i->id,
                'scope' => $i->cooperative_id ? 'COOPERATIVE' : 'NATIONAL',
                'canonical_name' => $i->canonical_name,
                'normalized_name' => $i->normalized_name,
                'aliases' => $i->aliases ?? [],
                'regulatory_status' => $i->regulatory_status,
                'category' => $i->category,
                'resistance_group' => $i->resistance_group,
                'formulation' => $i->formulation,
                'compatibility_tags' => $i->compatibility_tags ?? [],
                'default_phi_days' => (int) $i->default_phi_days,
                'recommended_dose_min' => $i->recommended_dose_min !== null ? (float) $i->recommended_dose_min : null,
                'recommended_dose_max' => $i->recommended_dose_max !== null ? (float) $i->recommended_dose_max : null,
                'dose_unit' => $i->dose_unit,
            ])->values()->all(),
            'compatibility_rules' => $rules->map(fn ($r) => [
                'id' => $r->id,
                'scope' => $r->cooperative_id ? 'COOPERATIVE' : 'SYSTEM',
                'rule_code' => $r->rule_code,
                'match_type' => $r->match_type,
                'left_key' => $r->left_key,
                'right_key' => $r->right_key,
                'window_days' => $r->window_days,
                'severity' => $r->severity,
                'reason' => $r->reason,
                'recommendation' => $r->recommendation,
                'is_system_locked' => (bool) $r->is_system_locked,
            ])->values()->all(),
        ];
    }

    /**
     * Cập nhật hoạt chất thuộc Từ điển riêng của HTX (chặn sửa danh mục Quốc gia hoặc HTX khác).
     */
    public function updateCooperativeIngredient(
        string $id,
        array $data,
        string $cooperativeId,
        ?string $actorId = null
    ): PesticideActiveIngredientModel {
        $ingredient = PesticideActiveIngredientModel::find($id);
        if (!$ingredient) {
            throw new DomainException('Hoạt chất không tồn tại trong hệ thống', 'INGREDIENT_NOT_FOUND', null, 404);
        }

        if ($ingredient->cooperative_id === null) {
            throw new DomainException(
                'Không được sửa trực tiếp hoạt chất thuộc Danh mục Pháp lý Quốc gia. Hãy tạo bản ghi mở rộng riêng cho HTX.',
                'ERR_NATIONAL_INGREDIENT_IMMUTABLE',
                null,
                403
            );
        }

        if ($ingredient->cooperative_id !== $cooperativeId) {
            throw new DomainException(
                'Bạn không có quyền chỉnh sửa hoạt chất thuộc Từ điển riêng của Hợp tác xã khác',
                'UNAUTHORIZED_TENANT_ACCESS',
                null,
                403
            );
        }

        $candidateTerms = [];
        if (isset($data['canonical_name']) && trim((string) $data['canonical_name']) !== '') {
            $candidateTerms[] = (string) $data['canonical_name'];
        }
        if (isset($data['aliases']) && is_array($data['aliases'])) {
            foreach ($data['aliases'] as $alias) {
                if (is_string($alias) && trim($alias) !== '') {
                    $candidateTerms[] = $alias;
                }
            }
        }
        foreach ($candidateTerms as $term) {
            $banned = $this->detectBannedIngredient($term, now(), $cooperativeId);
            if ($banned) {
                throw new DomainException(
                    "Tên hoạt chất hoặc biệt dược [{$term}] chứa hoạt chất CẤM [{$banned['canonical_name']}] theo {$banned['legal_document_no']}",
                    'ERR_PROHIBITED_SUBSTANCE_PROMOTE',
                    $banned,
                    422
                );
            }
        }

        $before = $ingredient->toArray();
        $updates = [];

        if (array_key_exists('canonical_name', $data) && trim((string) $data['canonical_name']) !== '') {
            $updates['canonical_name'] = trim((string) $data['canonical_name']);
            $updates['normalized_name'] = mb_strtolower($updates['canonical_name']);
        }
        if (array_key_exists('aliases', $data)) {
            $updates['aliases'] = array_values(array_unique(array_filter(array_map(
                fn ($a) => mb_strtolower(trim((string) $a)),
                is_array($data['aliases']) ? $data['aliases'] : []
            ))));
        }
        if (array_key_exists('regulatory_status', $data)) {
            $updates['regulatory_status'] = strtoupper((string) $data['regulatory_status']);
        }
        if (array_key_exists('category', $data)) {
            $updates['category'] = strtoupper((string) $data['category']);
        }
        if (array_key_exists('resistance_group', $data)) {
            $updates['resistance_group'] = $data['resistance_group'] ? trim((string) $data['resistance_group']) : null;
        }
        if (array_key_exists('formulation', $data)) {
            $updates['formulation'] = $data['formulation'] ? strtoupper(trim((string) $data['formulation'])) : null;
        }
        if (array_key_exists('compatibility_tags', $data)) {
            $updates['compatibility_tags'] = array_values(array_unique(array_filter(array_map(
                fn ($t) => strtoupper(trim((string) $t)),
                is_array($data['compatibility_tags']) ? $data['compatibility_tags'] : []
            ))));
        }
        if (array_key_exists('default_phi_days', $data)) {
            $updates['default_phi_days'] = max(0, (int) $data['default_phi_days']);
        }
        if (array_key_exists('recommended_dose_min', $data)) {
            $updates['recommended_dose_min'] = $data['recommended_dose_min'] !== null ? (float) $data['recommended_dose_min'] : null;
        }
        if (array_key_exists('recommended_dose_max', $data)) {
            $updates['recommended_dose_max'] = $data['recommended_dose_max'] !== null ? (float) $data['recommended_dose_max'] : null;
        }
        if (array_key_exists('dose_unit', $data)) {
            $updates['dose_unit'] = $data['dose_unit'] ? trim((string) $data['dose_unit']) : null;
        }
        if (array_key_exists('crop_scopes', $data)) {
            $updates['crop_scopes'] = array_values(array_filter(array_map(
                fn ($c) => trim((string) $c),
                is_array($data['crop_scopes']) ? $data['crop_scopes'] : []
            )));
        }
        if (array_key_exists('mrl_limits', $data)) {
            $updates['mrl_limits'] = is_array($data['mrl_limits']) ? $data['mrl_limits'] : null;
        }
        if (array_key_exists('safety_notes', $data)) {
            $updates['safety_notes'] = $data['safety_notes'] !== null ? trim((string) $data['safety_notes']) : null;
        }
        if (array_key_exists('is_active', $data)) {
            $updates['is_active'] = (bool) $data['is_active'];
        }

        if (!empty($updates)) {
            $ingredient->update($updates);
            AgrochemicalCacheKeys::bumpTenantVersionHash($cooperativeId);

            $this->auditService->log(
                action: 'AGROCHEM_COOP_INGREDIENT_UPDATED',
                entityType: 'PesticideActiveIngredient',
                entityId: $ingredient->id,
                before: $before,
                after: $ingredient->fresh()->toArray(),
                actorId: $actorId,
                cooperativeId: $cooperativeId
            );
        }

        return $ingredient->fresh();
    }

    /**
     * Ngừng kích hoạt mềm (Soft Deactivate) hoạt chất thuộc Từ điển riêng HTX — cấm Hard Delete (R-SYS-002).
     */
    public function deactivateCooperativeIngredient(
        string $id,
        string $cooperativeId,
        ?string $actorId = null
    ): PesticideActiveIngredientModel {
        $ingredient = $this->updateCooperativeIngredient($id, ['is_active' => false], $cooperativeId, $actorId);

        $this->auditService->log(
            action: 'AGROCHEM_COOP_INGREDIENT_DEACTIVATED',
            entityType: 'PesticideActiveIngredient',
            entityId: $ingredient->id,
            after: ['canonical_name' => $ingredient->canonical_name, 'is_active' => false],
            actorId: $actorId,
            cooperativeId: $cooperativeId
        );

        return $ingredient;
    }

    /**
     * Đối soát liên kết giữa Kho Vật tư HTX (materials) và Kho Tri thức BVTV.
     * Cô lập tuyệt đối theo cooperative_id.
     */
    public function getWarehouseCatalogAudit(string $cooperativeId): array
    {
        $materials = MaterialModel::with('batches')
            ->where('cooperative_id', $cooperativeId)
            ->where('status', 'ACTIVE')
            ->get();

        $activeIngredients = $this->getIngredientsForDate(now(), $cooperativeId);

        $linkedByIngredient = [];
        $unlinkedPesticides = [];
        $restrictedCount = 0;
        $expiringSoonCount = 0;
        $today = now()->startOfDay();

        foreach ($materials as $mat) {
            $safety = is_array($mat->safety_information) ? $mat->safety_information : [];
            $isBiocontrolAgent = (bool) ($safety['is_biocontrol_agent'] ?? false);
            $catUpper = strtoupper((string) $mat->category);
            $isPesticide = str_contains($catUpper, 'PEST') || str_contains($catUpper, 'BVTV');

            if (strtoupper((string) ($mat->regulatory_status ?? '')) === 'REGULATORY_RESTRICTED') {
                $restrictedCount++;
            }

            foreach ($mat->batches as $b) {
                if ((float) $b->quantity > 0 && $b->expired_at) {
                    $diff = (int) $today->diffInDays($b->expired_at->startOfDay(), false);
                    if ($diff <= 30) {
                        $expiringSoonCount++;
                    }
                }
            }

            if ($mat->active_ingredient_id) {
                $linkedByIngredient[$mat->active_ingredient_id][] = [
                    'id' => $mat->id,
                    'sku' => $mat->sku,
                    'name' => $mat->name,
                    'category' => $mat->category,
                    'unit' => $mat->unit,
                    'usage_unit' => $mat->usage_unit,
                    'regulatory_status' => $mat->regulatory_status ?? 'COMPLIANT',
                ];
            } elseif ($isPesticide && !$isBiocontrolAgent) {
                // Attempt fuzzy match suggestion from active catalog
                $searchBlob = mb_strtolower($mat->name.' '.((string) ($safety['active_ingredient'] ?? '')));
                $suggested = $activeIngredients->first(function ($ing) use ($searchBlob) {
                    if ($ing->regulatory_status === 'BANNED') {
                        return false;
                    }
                    if (str_contains($searchBlob, mb_strtolower($ing->canonical_name))) {
                        return true;
                    }
                    foreach (is_array($ing->aliases) ? $ing->aliases : [] as $al) {
                        $alNorm = mb_strtolower(trim((string) $al));
                        if (mb_strlen($alNorm) >= 3 && str_contains($searchBlob, $alNorm)) {
                            return true;
                        }
                    }

                    return false;
                });

                $unlinkedPesticides[] = [
                    'id' => $mat->id,
                    'sku' => $mat->sku,
                    'name' => $mat->name,
                    'unit' => $mat->unit,
                    'active_ingredient_text' => $safety['active_ingredient'] ?? null,
                    'phi_days' => isset($safety['phi_days']) ? (int) $safety['phi_days'] : null,
                    'suggested_ingredient_id' => $suggested?->id,
                    'suggested_ingredient_name' => $suggested?->canonical_name,
                ];
            }
        }

        return [
            'linked_materials_by_ingredient' => $linkedByIngredient,
            'unlinked_pesticide_materials' => $unlinkedPesticides,
            'unlinked_count' => count($unlinkedPesticides),
            'linked_materials_count' => collect($linkedByIngredient)->flatten(1)->count(),
            'restricted_materials_count' => $restrictedCount,
            'expiring_or_expired_batches_count' => $expiringSoonCount,
        ];
    }

    /**
     * So sánh chi tiết thay đổi (Diff) giữa 2 phiên bản Thông tư Danh mục BVTV Quốc gia.
     */
    public function diffVersions(string $versionId, ?string $compareToId = null): array
    {
        $target = PesticideCatalogVersionModel::find($versionId);
        if (!$target) {
            throw new DomainException('Không tìm thấy phiên bản danh mục cần so sánh', 'CATALOG_VERSION_NOT_FOUND', null, 404);
        }

        $base = null;
        if ($compareToId) {
            $base = PesticideCatalogVersionModel::find($compareToId);
        } else {
            $base = PesticideCatalogVersionModel::where('id', '!=', $target->id)
                ->where(function ($q) use ($target) {
                    $q->whereDate('effective_from', '<', $target->effective_from)
                        ->orWhere(function ($q2) use ($target) {
                            $q2->whereDate('effective_from', '=', $target->effective_from)
                                ->where('created_at', '<', $target->created_at);
                        });
                })
                ->orderByDesc('effective_from')
                ->orderByDesc('created_at')
                ->first();
        }

        $targetRows = PesticideActiveIngredientModel::where('catalog_version_id', $target->id)
            ->whereNull('cooperative_id')
            ->get()
            ->keyBy('normalized_name');

        $baseRows = $base
            ? PesticideActiveIngredientModel::where('catalog_version_id', $base->id)
                ->whereNull('cooperative_id')
                ->get()
                ->keyBy('normalized_name')
            : collect();

        $added = [];
        $removed = [];
        $statusChanged = [];
        $phiChanged = [];

        foreach ($targetRows as $norm => $row) {
            if (!$baseRows->has($norm)) {
                $added[] = [
                    'canonical_name' => $row->canonical_name,
                    'regulatory_status' => $row->regulatory_status,
                    'default_phi_days' => (int) $row->default_phi_days,
                    'category' => $row->category,
                ];
                continue;
            }
            $prev = $baseRows->get($norm);
            if ($prev->regulatory_status !== $row->regulatory_status) {
                $statusChanged[] = [
                    'canonical_name' => $row->canonical_name,
                    'from_status' => $prev->regulatory_status,
                    'to_status' => $row->regulatory_status,
                    'is_newly_banned' => $row->regulatory_status === 'BANNED' && $prev->regulatory_status !== 'BANNED',
                ];
            }
            if ((int) $prev->default_phi_days !== (int) $row->default_phi_days) {
                $phiChanged[] = [
                    'canonical_name' => $row->canonical_name,
                    'from_phi' => (int) $prev->default_phi_days,
                    'to_phi' => (int) $row->default_phi_days,
                ];
            }
        }

        foreach ($baseRows as $norm => $prev) {
            if (!$targetRows->has($norm)) {
                $removed[] = [
                    'canonical_name' => $prev->canonical_name,
                    'regulatory_status' => $prev->regulatory_status,
                ];
            }
        }

        return [
            'target_version' => [
                'id' => $target->id,
                'version_code' => $target->version_code,
                'legal_document_no' => $target->legal_document_no,
                'name' => $target->name,
                'effective_from' => $target->effective_from?->format('Y-m-d'),
                'status' => $target->status,
                'total_ingredients' => $targetRows->count(),
            ],
            'base_version' => $base ? [
                'id' => $base->id,
                'version_code' => $base->version_code,
                'legal_document_no' => $base->legal_document_no,
                'name' => $base->name,
                'effective_from' => $base->effective_from?->format('Y-m-d'),
                'status' => $base->status,
                'total_ingredients' => $baseRows->count(),
            ] : null,
            'added' => $added,
            'removed' => $removed,
            'status_changed' => $statusChanged,
            'phi_changed' => $phiChanged,
            'summary' => [
                'added_count' => count($added),
                'removed_count' => count($removed),
                'status_changed_count' => count($statusChanged),
                'newly_banned_count' => count(array_filter($statusChanged, fn ($c) => $c['is_newly_banned'])),
                'phi_changed_count' => count($phiChanged),
            ],
        ];
    }
}
