<?php

namespace Modules\Inventory\Application\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;
use Modules\Notification\Domain\Notifications\SecurityAlertNotification;

/**
 * Scans cooperative materials against newly published agrochemical banned lists,
 * locks non-compliant inventory items as REGULATORY_RESTRICTED, and notifies
 * each cooperative's owners and storekeepers strictly within tenant boundaries.
 */
class ScanInventoryRegulatoryJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(
        public string $catalogVersionId
    ) {}

    public function handle(): int
    {
        if (!Schema::hasTable('pesticide_catalog_versions') || !Schema::hasColumn('materials', 'regulatory_status')) {
            return 0;
        }

        $version = PesticideCatalogVersionModel::find($this->catalogVersionId);
        if (!$version) {
            return 0;
        }

        $bannedIngredients = PesticideActiveIngredientModel::where('catalog_version_id', $version->id)
            ->where('regulatory_status', 'BANNED')
            ->where('is_active', true)
            ->get();

        if ($bannedIngredients->isEmpty()) {
            return 0;
        }

        $auditService = app(AuditService::class);
        $totalRestricted = 0;

        $cooperatives = CooperativeModel::all();
        foreach ($cooperatives as $coop) {
            $materials = MaterialModel::withoutTenantScope()
                ->where('cooperative_id', $coop->id)
                ->get();

            $newlyRestrictedNames = [];

            foreach ($materials as $material) {
                $matchedBanned = $this->findMatchingBanned($material, $bannedIngredients);

                if (!$matchedBanned) {
                    continue;
                }

                if ($material->regulatory_status === 'REGULATORY_RESTRICTED') {
                    continue;
                }

                $docLabel = $version->legal_document_no ?: $version->version_code;
                $reason = "Chứa hoạt chất CẤM [{$matchedBanned->canonical_name}] theo {$docLabel}";

                DB::transaction(function () use ($material, $matchedBanned, $reason, $auditService, $coop): void {
                    $before = $material->toArray();
                    $material->update([
                        'regulatory_status' => 'REGULATORY_RESTRICTED',
                        'active_ingredient_id' => $matchedBanned->id,
                        'restricted_reason' => $reason,
                        'restricted_at' => now(),
                    ]);

                    $auditService->log(
                        action: 'MATERIAL_REGULATORY_RESTRICTED',
                        entityType: 'Material',
                        entityId: $material->id,
                        before: ['regulatory_status' => $before['regulatory_status'] ?? 'COMPLIANT'],
                        after: [
                            'regulatory_status' => 'REGULATORY_RESTRICTED',
                            'restricted_reason' => $reason,
                            'catalog_version_id' => $this->catalogVersionId,
                        ],
                        cooperativeId: $coop->id
                    );
                });

                $newlyRestrictedNames[] = "{$material->sku} ({$material->name})";
                $totalRestricted++;
            }

            if (!empty($newlyRestrictedNames)) {
                $recipients = UserModel::where('cooperative_id', $coop->id)
                    ->whereHas('roles', function ($q) {
                        $q->whereIn('code', ['HTX_OWNER', 'HTX_DIRECTOR', 'STOREKEEPER', 'AGRICULTURE_OFFICER']);
                    })
                    ->get();

                $summaryList = implode(', ', array_slice($newlyRestrictedNames, 0, 5));
                if (count($newlyRestrictedNames) > 5) {
                    $summaryList .= ' (+'.(count($newlyRestrictedNames) - 5).' vật tư khác)';
                }

                $docLabel = $version->legal_document_no ?: $version->version_code;
                $notification = new SecurityAlertNotification(
                    actionCode: 'MATERIAL_REGULATORY_RESTRICTED',
                    title: 'Cảnh báo pháp lý: Đình chỉ xuất kho vật tư chứa hoạt chất cấm',
                    message: "Sau khi áp dụng {$docLabel}, hệ thống đã tự động khóa xuất kho ".count($newlyRestrictedNames)." vật tư: {$summaryList}. Vui lòng niêm phong và xử lý tồn kho.",
                    auditId: (string) Str::uuid(),
                    details: [
                        'catalog_version_id' => $version->id,
                        'version_code' => $version->version_code,
                        'restricted_materials' => $newlyRestrictedNames,
                    ]
                );

                foreach ($recipients as $user) {
                    $user->notify(clone $notification);
                }
            }
        }

        return $totalRestricted;
    }

    private function findMatchingBanned(MaterialModel $material, $bannedIngredients): ?PesticideActiveIngredientModel
    {
        $safety = is_array($material->safety_information) ? $material->safety_information : [];
        $haystack = mb_strtolower(trim(implode(' ', array_filter([
            (string) $material->name,
            (string) ($safety['active_ingredient'] ?? ''),
            (string) ($safety['description'] ?? ''),
        ]))));

        if ($haystack === '') {
            return null;
        }

        foreach ($bannedIngredients as $banned) {
            if ($banned->cooperative_id && $banned->cooperative_id !== $material->cooperative_id) {
                continue;
            }
            $terms = array_unique(array_filter(array_merge(
                [$banned->normalized_name, mb_strtolower($banned->canonical_name)],
                is_array($banned->aliases) ? $banned->aliases : []
            )));

            foreach ($terms as $term) {
                $t = mb_strtolower(trim((string) $term));
                if ($t !== '' && str_contains($haystack, $t)) {
                    return $banned;
                }
            }
        }

        return null;
    }
}
