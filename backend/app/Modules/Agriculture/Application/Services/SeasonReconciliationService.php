<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\SeasonMaterialReconciliationModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Inventory\Application\Services\MaterialReconciliationService;
use Modules\Inventory\Infrastructure\Persistence\Models\MaterialModel;

class SeasonReconciliationService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly AuditService $auditService,
        private readonly MaterialReconciliationService $materialReconciliationService
    ) {}

    public function getReconciliationsBySeason(string $seasonId, bool $forceRefresh = false): Collection
    {
        $season = CropSeasonModel::with([
            'productionUnit' => fn ($q) => $q->withoutTenantScope(),
        ])->find($seasonId);
        if (!$season) {
            throw new DomainException('Mùa vụ sản xuất không tồn tại', 'CROP_SEASON_NOT_FOUND', null, 404);
        }
        $this->validateTenant($season->productionUnit?->cooperative_id);

        $live = $this->materialReconciliationService->reconcileSeasonMaterials($seasonId);
        $liveItems = collect($live['items'] ?? [])->keyBy('material_id');

        $existing = SeasonMaterialReconciliationModel::with(['material', 'reconciler', 'cropSeason'])
            ->where('crop_season_id', $seasonId)
            ->get()
            ->keyBy('material_id');

        $cooperativeId = $season->productionUnit->cooperative_id;

        if ($season->logbook_status !== 'FROZEN_ARCHIVED') {
            foreach ($liveItems as $matId => $liveItem) {
                $existingRow = $existing->get($matId);
                $received = (float) ($liveItem['issued_qty'] ?? 0);
                $used = (float) ($liveItem['logged_qty'] ?? 0);
                $unit = $liveItem['unit'] ?? 'kg';

                if (!$existingRow) {
                    $actualClosing = 0.0;
                    $variance = round($actualClosing - ($received - $used), 4);

                    SeasonMaterialReconciliationModel::create([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $cooperativeId,
                        'crop_season_id' => $season->id,
                        'material_id' => $matId,
                        'material_name' => $liveItem['material_name'] ?? 'Vật tư nông nghiệp',
                        'unit' => $unit,
                        'opening_balance' => 0,
                        'received_from_coop' => $received,
                        'used_in_logbook' => $used,
                        'actual_closing_balance' => $actualClosing,
                        'variance' => $variance,
                        'empty_packaging_returned' => (int) ($liveItem['returned_bottles'] ?? 0),
                        'waste_disposal_slip_code' => 'TH-RTH-'.strtoupper(substr(str_replace('-', '', $season->id), 0, 6)),
                        'reconciliation_notes' => 'Tự động tổng hợp 3 chiều từ phiếu xuất kho (Mẫu 02-VT) & nhật ký canh tác',
                        'status' => 'DRAFT',
                    ]);
                } elseif ($existingRow->status === 'DRAFT' || $forceRefresh) {
                    $opening = (float) $existingRow->opening_balance;
                    $actual = (float) $existingRow->actual_closing_balance;
                    $variance = round($actual - ($opening + $received - $used), 4);

                    $existingRow->update([
                        'material_name' => $liveItem['material_name'] ?? $existingRow->material_name,
                        'unit' => $unit,
                        'received_from_coop' => $received,
                        'used_in_logbook' => $used,
                        'variance' => $variance,
                    ]);
                }
            }
        }

        $records = SeasonMaterialReconciliationModel::with(['material', 'reconciler', 'cropSeason'])
            ->where('crop_season_id', $seasonId)
            ->orderBy('material_name')
            ->get();

        foreach ($records as $record) {
            $record->setAttribute('_live_metrics', $liveItems->get($record->material_id));
        }

        return $records;
    }

    public function saveReconciliation(string $seasonId, array $items, ?string $reconciledBy = null): Collection
    {
        $season = CropSeasonModel::with([
            'productionUnit' => fn ($q) => $q->withoutTenantScope(),
        ])->find($seasonId);
        if (!$season) {
            throw new DomainException('Mùa vụ sản xuất không tồn tại', 'CROP_SEASON_NOT_FOUND', null, 404);
        }
        $this->validateTenant($season->productionUnit?->cooperative_id);

        if ($season->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký của mùa vụ này đã bị khóa đóng băng, không thể chỉnh sửa', 'LOGBOOK_FROZEN', null, 403);
        }

        $cooperativeId = $season->productionUnit->cooperative_id;
        $live = $this->materialReconciliationService->reconcileSeasonMaterials($seasonId);
        $liveItems = collect($live['items'] ?? [])->keyBy('material_id');
        $savedItems = collect();

        foreach ($items as $item) {
            $materialId = $item['material_id'];
            $material = MaterialModel::where('cooperative_id', $cooperativeId)->where('id', $materialId)->first();
            $liveItem = $liveItems->get($materialId);

            // Server-side authoritative recomputation: NEVER trust client-tampered received/used numbers
            $received = $liveItem !== null
                ? (float) ($liveItem['issued_qty'] ?? 0)
                : (float) ($item['received_from_coop'] ?? 0);
            $used = $liveItem !== null
                ? (float) ($liveItem['logged_qty'] ?? 0)
                : (float) ($item['used_in_logbook'] ?? 0);

            $opening = max(0.0, (float) ($item['opening_balance'] ?? 0));
            $actual = max(0.0, (float) ($item['actual_closing_balance'] ?? 0));
            $variance = round($actual - ($opening + $received - $used), 4);

            $resolvedName = $liveItem['material_name'] ?? $material?->name ?? ($item['material_name'] ?? 'Vật tư nông nghiệp');
            $resolvedUnit = $liveItem['unit'] ?? $material?->unit ?? ($item['unit'] ?? 'kg');

            $record = SeasonMaterialReconciliationModel::updateOrCreate(
                [
                    'crop_season_id' => $seasonId,
                    'material_id' => $materialId,
                ],
                [
                    'cooperative_id' => $cooperativeId,
                    'material_name' => $resolvedName,
                    'unit' => $resolvedUnit,
                    'opening_balance' => $opening,
                    'received_from_coop' => $received,
                    'used_in_logbook' => $used,
                    'actual_closing_balance' => $actual,
                    'variance' => $variance,
                    'empty_packaging_returned' => (int) ($item['empty_packaging_returned'] ?? 0),
                    'waste_disposal_slip_code' => $item['waste_disposal_slip_code'] ?? null,
                    'reconciliation_notes' => $item['reconciliation_notes'] ?? null,
                    'status' => 'CONFIRMED',
                    'reconciled_by' => $reconciledBy ?: (auth()->check() ? auth()->id() : null),
                ]
            );

            $record->setAttribute('_live_metrics', $liveItem);
            $savedItems->push($record);
        }

        $this->auditService->log(
            action: 'SEASON_MATERIAL_RECONCILED',
            entityType: 'CropSeason',
            entityId: $seasonId,
            after: ['reconciled_count' => $savedItems->count()],
            cooperativeId: $cooperativeId
        );

        $savedItems->each(fn ($r) => $r->load(['material', 'reconciler', 'cropSeason']));

        return $savedItems;
    }

    public function freezeLogbook(string $seasonId, ?string $frozenBy = null): CropSeasonModel
    {
        $season = CropSeasonModel::with([
            'productionUnit' => fn ($q) => $q->withoutTenantScope(),
            'farmingLogs.items',
            'harvests',
            'reconciliations',
        ])->find($seasonId);
        if (!$season) {
            throw new DomainException('Mùa vụ sản xuất không tồn tại', 'CROP_SEASON_NOT_FOUND', null, 404);
        }
        $this->validateTenant($season->productionUnit?->cooperative_id);

        if ($season->logbook_status === 'FROZEN_ARCHIVED') {
            throw new DomainException('Sổ nhật ký vụ mùa đã được khóa trước đó', 'ALREADY_FROZEN', null, 400);
        }

        if ($season->reconciliations()->where('status', 'DRAFT')->exists()) {
            throw new DomainException(
                'Còn bảng đối soát vật tư ở trạng thái Nháp (DRAFT). Vui lòng xác nhận đối soát 3 chiều trước khi khóa sổ nhật ký!',
                'RECONCILIATION_CONFIRMATION_REQUIRED',
                null,
                422
            );
        }

        // Tính toán chuỗi băm Merkle Root SHA-256 từ toàn bộ nhật ký canh tác (bao gồm hỗn hợp Tank-Mix) và thu hoạch
        $logHashes = $season->farmingLogs->map(function ($log) {
            $itemsSig = $log->items && $log->items->isNotEmpty()
                ? json_encode($log->items->map(fn ($it) => [$it->material_id, $it->material_name, $it->quantity_applied, $it->phi_days])->values()->all())
                : '';

            return hash('sha256', $log->id.$log->activity_date.$log->activity_type.($log->quantity_applied ?? '0').($log->active_ingredient ?? '').$itemsSig);
        })->values()->all();

        $harvestHashes = $season->harvests->map(function ($h) {
            return hash('sha256', $h->id.$h->harvest_date.$h->quantity.($h->weighing_slip_code ?? ''));
        })->values()->all();

        $combinedHash = hash('sha256', implode('|', array_merge($logHashes, $harvestHashes, [
            $season->id,
            $season->name,
            now()->toIso8601String(),
        ])));

        $season->update([
            'logbook_status' => 'FROZEN_ARCHIVED',
            'logbook_frozen_at' => now(),
            'logbook_final_hash' => $combinedHash,
        ]);

        $this->auditService->log(
            action: 'SEASON_LOGBOOK_FROZEN',
            entityType: 'CropSeason',
            entityId: $seasonId,
            after: [
                'logbook_status' => 'FROZEN_ARCHIVED',
                'final_hash' => $combinedHash,
                'frozen_by' => $frozenBy ?: (auth()->check() ? auth()->id() : null),
            ],
            cooperativeId: $season->productionUnit->cooperative_id
        );

        return $season;
    }

    private function validateTenant(?string $tenantId): void
    {
        if ($this->tenantContext->hasTenant() && (!$tenantId || $this->tenantContext->getCooperativeId() !== $tenantId)) {
            throw new DomainException('Bạn không có quyền truy cập dữ liệu của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }
    }
}
