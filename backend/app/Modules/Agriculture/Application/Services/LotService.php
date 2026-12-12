<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\DTOs\CreateLotDTO;
use Modules\Agriculture\Domain\Entities\Lot;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\HarvestModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\LotTransformationModel;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Application\Services\TenantContext;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;

class LotService
{
    public function __construct(
        private readonly TenantContext $tenantContext,
        private readonly HarvestService $harvestService,
        private readonly AuditService $auditService
    ) {}

    public function listLots(array $filters = [], int $perPage = 15, string $sort = '-created_at'): LengthAwarePaginator
    {
        $query = LotModel::with(['harvest.cropSeason.productionUnit', 'harvest.plot']);

        if ($this->tenantContext->hasTenant()) {
            $tenantId = $this->tenantContext->getCooperativeId();
            $query->whereHas('harvest.cropSeason.productionUnit', function ($q) use ($tenantId) {
                $q->where('cooperative_id', $tenantId);
            });
        }

        if (!empty($filters['search'])) {
            $search = '%'.trim($filters['search']).'%';
            $likeOp = DB::connection()->getDriverName() === 'pgsql' ? 'ILIKE' : 'LIKE';
            $query->where('lot_code', $likeOp, $search);
        }

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        $sortDirection = str_starts_with($sort, '-') ? 'desc' : 'asc';
        $sortField = ltrim($sort, '-');
        $allowedSorts = ['created_at', 'lot_code', 'quantity'];

        if (in_array($sortField, $allowedSorts, true)) {
            $query->orderBy($sortField, $sortDirection);
        } else {
            $query->orderBy('created_at', 'desc');
        }

        return $query->paginate(min(max($perPage, 1), 100));
    }

    public function getLotById(string $id): LotModel
    {
        $query = LotModel::with([
            'harvest.cropSeason' => fn ($q) => $q->withoutGlobalScope('tenant')->with([
                'productionUnit' => fn ($uq) => $uq->withoutGlobalScope('tenant')->with('cooperative'),
            ]),
            'harvest.plot.memberAssignments.member',
        ]);

        $lot = Str::isUuid($id)
            ? $query->find($id)
            : $query->where('lot_code', $id)->first();

        if (!$lot) {
            throw new DomainException('Lô sản phẩm không tồn tại trong hệ thống', 'LOT_NOT_FOUND', null, 404);
        }

        $lotCoopId = $lot->harvest?->cropSeason?->productionUnit?->cooperative_id;
        if ($this->tenantContext->hasTenant() && $lotCoopId !== $this->tenantContext->getCooperativeId()) {
            throw new DomainException('Bạn không có quyền truy cập lô sản phẩm của Hợp tác xã khác', 'UNAUTHORIZED_TENANT_ACCESS', null, 403);
        }

        return $lot;
    }

    public function getLotTraceability(string $id): array
    {
        $lot = $this->getLotById($id);
        $harvest = $lot->harvest;
        $season = $harvest->cropSeason;
        $unit = $season->productionUnit;
        $coop = $unit->cooperative;
        $plot = $harvest->plot;
        $memberAssignment = $plot?->memberAssignments?->first();
        $assignedMember = $memberAssignment?->member?->full_name;

        $logs = FarmingLogModel::with(['performer', 'material', 'items.material'])
            ->where('crop_season_id', $season->id)
            ->where('plot_id', $plot->id)
            ->whereNotIn('status', ['REJECTED', 'VOIDED'])
            ->where('activity_date', '<=', $harvest->harvest_date->format('Y-m-d'))
            ->orderBy('activity_date', 'desc')
            ->get();

        return [
            'lot' => [
                'id' => $lot->id,
                'lot_code' => $lot->lot_code,
                'quantity' => (float) $lot->quantity,
                'unit' => $lot->unit,
                'status' => $lot->status,
                'created_at' => $lot->created_at?->toIso8601String(),
            ],
            'harvest' => [
                'id' => $harvest->id,
                'harvest_date' => $harvest->harvest_date?->format('Y-m-d'),
                'quantity' => (float) $harvest->quantity,
                'unit' => $harvest->unit,
                'quality_information' => $harvest->quality_information,
                'kcs_status' => $harvest->kcs_status ?? 'PENDING_KCS',
                'kcs_gate_check' => $harvest->kcs_gate_check,
                'kcs_quick_lab' => $harvest->kcs_quick_lab,
                'grade' => $harvest->grade ?? 'GRADE_B',
                'brix_level' => $harvest->brix_level !== null ? (float) $harvest->brix_level : null,
                'uniformity_rate' => $harvest->uniformity_rate !== null ? (float) $harvest->uniformity_rate : null,
                'stage_number' => $harvest->stage_number ?? 1,
                'weighing_slip_code' => $harvest->weighing_slip_code,
                'rejection_weight_kg' => $harvest->rejection_weight_kg !== null ? (float) $harvest->rejection_weight_kg : 0.0,
                'last_spray_date' => $harvest->last_spray_date,
                'last_active_ingredient' => $harvest->last_active_ingredient,
                'days_since_last_spray' => $harvest->days_since_last_spray,
            ],
            'crop_season' => [
                'id' => $season->id,
                'name' => $season->name,
                'crop' => $season->crop,
                'start_date' => $season->start_date?->format('Y-m-d'),
                'expected_end_date' => $season->expected_end_date?->format('Y-m-d'),
                'seed_supplier' => $season->seed_supplier,
                'seedling_standard_checklist' => $season->seedling_standard_checklist,
                'buyer_contract_info' => $season->buyer_contract_info,
                'puc_quota_kg' => $season->puc_quota_kg !== null ? (float) $season->puc_quota_kg : null,
            ],
            'farm_plot' => [
                'id' => $plot->id,
                'plot_code' => $plot->plot_code,
                'plot_name' => $plot->plot_name ?? "Thửa đất {$plot->plot_code}",
                'area' => (float) $plot->area,
                'national_cadastral_code' => $plot->national_cadastral_code,
                'land_sheet_number' => $plot->land_sheet_number,
                'land_parcel_number' => $plot->land_parcel_number,
                'greenhouse_type' => $plot->greenhouse_type,
                'substrate_bag_count' => $plot->substrate_bag_count !== null ? (int) $plot->substrate_bag_count : null,
                'planting_density_per_sqm' => $plot->planting_density_per_sqm !== null ? (float) $plot->planting_density_per_sqm : null,
                'assigned_member' => $assignedMember,
            ],
            'production_unit' => [
                'id' => $unit->id,
                'unit_code' => $unit->unit_code,
                'name' => $unit->name,
                'crop' => $unit->crop,
                'area' => (float) $unit->area,
            ],
            'cooperative' => [
                'id' => $coop?->id,
                'cooperative_code' => $coop?->cooperative_code,
                'legal_name' => $coop?->legal_name,
            ],
            'tt02_traceability_logs' => $logs->map(function ($log) use ($plot, $season) {
                $itemNames = $log->items && $log->items->count() > 0
                    ? $log->items->map(fn ($it) => $it->material?->name ?? $it->material_name)->filter()->implode(' + ')
                    : null;

                return [
                    'id' => $log->id,
                    'activity_type' => $log->activity_type,
                    'activity_date' => $log->activity_date?->format('Y-m-d'),
                    'description' => $log->description,
                    'plot_code' => $plot->plot_code,
                    'season_code' => $season->name,
                    'material_name' => $itemNames ?: ($log->material?->name ?? ($log->biocontrol_agent_name ? "Thiên địch {$log->biocontrol_agent_name}" : ($log->active_ingredient ? "Thuốc {$log->active_ingredient}" : null))),
                    'material_batch_number' => $log->material_batch_number ?? $log->material_lot_number,
                    'quantity_applied' => $log->quantity_applied ? (float) $log->quantity_applied : null,
                    'unit' => $log->unit,
                    'ec_solution' => $log->ec_solution ? (float) $log->ec_solution : null,
                    'ph_solution' => $log->ph_solution ? (float) $log->ph_solution : null,
                    'fertigation_method' => $log->fertigation_method,
                    'water_volume_liters' => $log->water_volume_liters ? (float) $log->water_volume_liters : null,
                    'pest_target' => $log->pest_target,
                    'pest_density' => $log->pest_density,
                    'biocontrol_agent_name' => $log->biocontrol_agent_name,
                    'biocontrol_release_rate' => $log->biocontrol_release_rate,
                    'active_ingredient' => $log->active_ingredient,
                    'resistance_group' => $log->resistance_group,
                    'phi_days' => $log->phi_days ? (int) $log->phi_days : null,
                    'is_phi_cleared' => (bool) $log->is_phi_cleared,
                    'gps_latitude' => $log->gps_latitude ? (float) $log->gps_latitude : null,
                    'gps_longitude' => $log->gps_longitude ? (float) $log->gps_longitude : null,
                    'attachment_reference' => $log->attachment_reference,
                    'performer_name' => $log->performer?->full_name,
                    'recorded_at' => $log->created_at?->toIso8601String(),
                ];
            }),
        ];
    }

    public function createLot(CreateLotDTO $dto): LotModel
    {
        $harvest = $this->harvestService->getHarvestById($dto->harvestId);

        $quantity = $dto->quantity ?: (float) $harvest->quantity;
        $unit = $dto->unit ?: $harvest->unit;

        // Generate lot_code according to GS1 Standard: LOT-[CoopCode]-[PlotCode]-[YYYYMMDD]-[Seq]
        $coopCode = $harvest->cropSeason->productionUnit->cooperative->cooperative_code ?? 'TT';
        $plotCode = $harvest->plot->plot_code ?? 'P001';
        $dateStr = now()->format('Ymd');
        $seq = str_pad((string) (LotModel::whereDate('created_at', now()->toDateString())->count() + 1), 2, '0', STR_PAD_LEFT);
        $lotCode = $dto->customLotCode ?: strtoupper("LOT-{$coopCode}-{$plotCode}-{$dateStr}-{$seq}");

        // Uniqueness check
        $exists = LotModel::where('lot_code', $lotCode)->exists();
        if ($exists) {
            $lotCode = strtoupper("LOT-{$coopCode}-{$plotCode}-{$dateStr}-".Str::random(4));
        }

        $domainEntity = new Lot(
            id: (string) Str::uuid(),
            lotCode: $lotCode,
            harvestId: $harvest->id,
            quantity: $quantity,
            unit: $unit,
            status: 'CREATED',
            sourceInformation: $dto->sourceInformation
        );

        $lot = LotModel::create([
            'id' => $domainEntity->id,
            'lot_code' => $domainEntity->lotCode,
            'harvest_id' => $domainEntity->harvestId,
            'quantity' => $domainEntity->quantity,
            'unit' => $domainEntity->unit,
            'status' => $domainEntity->status,
            'source_information' => $domainEntity->sourceInformation,
        ]);

        // Link harvest to lot
        $harvest->update(['lot_id' => $lot->id]);

        $this->auditService->log(
            action: 'LOT_CREATED',
            entityType: 'Lot',
            entityId: $lot->id,
            after: $lot->toArray(),
            cooperativeId: $harvest->cropSeason->productionUnit->cooperative_id
        );

        return $lot->load(['harvest.cropSeason.productionUnit', 'harvest.plot']);
    }

    /**
     * Get complete public traceability dossier by lot UUID or lot_code without authentication.
     */
    public function getPublicTraceability(string $identifier): array
    {
        $query = LotModel::with([
            'harvest.cropSeason.productionUnit.cooperative',
            'harvest.plot.memberAssignments.member',
            'products' => fn ($q) => $q->withoutTenantScope()->with('dossier.finalDecision'),
        ]);

        if (Str::isUuid($identifier)) {
            $lot = $query->where(function ($q) use ($identifier) {
                $q->where('id', $identifier)
                    ->orWhere('lot_code', $identifier);
            })->first();
        } else {
            $lot = $query->where('lot_code', $identifier)->first();
        }

        if (!$lot) {
            $harvestQuery = HarvestModel::with([
                'cropSeason.productionUnit.cooperative',
                'plot.memberAssignments.member',
                'lot.products' => fn ($q) => $q->withoutTenantScope()->with('dossier.finalDecision'),
            ]);

            $harvestLookup = null;
            if (Str::isUuid($identifier)) {
                $harvestLookup = $harvestQuery->find($identifier);
            }
            if (!$harvestLookup) {
                $harvestLookup = $harvestQuery->where('weighing_slip_code', $identifier)->first();
            }

            if ($harvestLookup && $harvestLookup->lot) {
                $lot = $harvestLookup->lot;
                $lot->setRelation('harvest', $harvestLookup);
            }
        }

        if (!$lot) {
            throw new DomainException("Không tìm thấy thông tin lô sản phẩm [{$identifier}] trong hệ thống truy xuất nguồn gốc", 'LOT_NOT_FOUND', null, 404);
        }

        $harvest = $lot->harvest;
        $season = $harvest?->cropSeason;
        $unit = $season?->productionUnit;
        $coop = $unit?->cooperative;
        $plot = $harvest?->plot;
        $memberAssignment = $plot?->memberAssignments?->first();
        $member = $memberAssignment?->member;

        $linkedProduct = $lot->products->first();
        if (!$linkedProduct && $coop) {
            $linkedProduct = ProductModel::withoutTenantScope()
                ->with('dossier.finalDecision')
                ->where('cooperative_id', $coop->id)
                ->when($plot, fn ($q) => $q->where('farm_plot_id', $plot->id))
                ->first();
        }

        // Retrieve real farming logs for this plot and season up to harvest date (never leak rejected/voided or post-harvest logs)
        $harvestDateStr = $harvest?->harvest_date ? $harvest->harvest_date->format('Y-m-d') : null;
        $logs = ($season && $plot)
            ? FarmingLogModel::with(['performer', 'material', 'items.material'])
                ->where('crop_season_id', $season->id)
                ->where('plot_id', $plot->id)
                ->whereNotIn('status', ['REJECTED', 'VOIDED'])
                ->when($harvestDateStr, fn ($q) => $q->whereDate('activity_date', '<=', $harvestDateStr))
                ->orderBy('activity_date', 'asc')
                ->get()
            : collect();

        $gpsPlotStr = $plot?->land_relation['gps_coordinates'] ?? null;

        $farmingJourney = $logs->map(function ($log, $idx) use ($gpsPlotStr) {
            $stageName = match (strtoupper((string) $log->activity_type)) {
                'LAND_PREPARATION', 'PLOWING' => 'Làm đất & Xử lý giá thể',
                'PLANTING', 'SOWING' => 'Xuống giống & Định hình vùng trồng',
                'FERTILIZATION', 'FERTILIZING', 'IRRIGATION' => ($log->fertigation_method ? 'Tưới dinh dưỡng & Kiểm soát EC/pH' : 'Bón phân dinh dưỡng'),
                'IPM_SCOUTING' => 'Điều tra giám sát dịch hại IPM',
                'BIOCONTROL', 'BIOCONTROL_RELEASE' => 'Phóng thả thiên địch sinh học',
                'SPRAYING', 'PEST_CONTROL' => 'Xử lý BVTV & Kiểm soát cách ly PHI',
                'CARE', 'PRUNING', 'WEEDING', 'MONITORING' => 'Chăm sóc & Tỉa cành',
                'HARVEST', 'HARVESTING' => 'Thu hoạch chọn lọc tại vườn',
                default => 'Hoạt động kỹ thuật: '.$log->activity_type,
            };

            $itemNames = $log->items && $log->items->count() > 0
                ? $log->items->map(fn ($it) => $it->material?->name ?? $it->material_name)->filter()->implode(' + ')
                : null;
            $itemActiveIngredients = $log->items && $log->items->count() > 0
                ? $log->items->pluck('active_ingredient')->filter()->unique()->implode(', ')
                : null;
            $itemResistance = $log->items && $log->items->count() > 0
                ? $log->items->pluck('resistance_group')->filter()->unique()->implode(', ')
                : null;
            $photoUrl = is_array($log->attachment_reference)
                ? ($log->attachment_reference['photo_url'] ?? $log->attachment_reference[0] ?? null)
                : null;
            $performerMasked = $log->performer?->full_name
                ? (mb_substr($log->performer->full_name, 0, 1).'*** '.collect(explode(' ', trim($log->performer->full_name)))->last())
                : null;

            return [
                'stage_number' => $idx + 1,
                'stage_name' => $stageName,
                'date' => $log->activity_date ? $log->activity_date->format('Y-m-d') : null,
                'activity_type' => $log->activity_type,
                'description' => $log->description,
                'performer_name' => $performerMasked,
                'materials_used' => $itemNames ?: ($log->material?->name ?? ($log->biocontrol_agent_name ? "Thiên địch {$log->biocontrol_agent_name}" : ($log->active_ingredient ? "Hoạt chất {$log->active_ingredient}" : null))),
                'material_batch_number' => $log->material_batch_number ?? $log->material_lot_number,
                'quantity_applied' => $log->quantity_applied !== null ? (float) $log->quantity_applied : null,
                'unit' => $log->unit,
                'ec_solution' => $log->ec_solution !== null ? (float) $log->ec_solution : null,
                'ph_solution' => $log->ph_solution !== null ? (float) $log->ph_solution : null,
                'fertigation_method' => $log->fertigation_method,
                'water_volume_liters' => $log->water_volume_liters !== null ? (float) $log->water_volume_liters : null,
                'pest_target' => $log->pest_target,
                'pest_density' => $log->pest_density,
                'biocontrol_agent_name' => $log->biocontrol_agent_name,
                'biocontrol_release_rate' => $log->biocontrol_release_rate,
                'active_ingredient' => $log->active_ingredient ?: ($itemActiveIngredients ?: null),
                'resistance_group' => $log->resistance_group ?: ($itemResistance ?: null),
                'phi_days' => $log->phi_days !== null ? (int) $log->phi_days : null,
                'is_phi_cleared' => (bool) $log->is_phi_cleared,
                'location_gps' => ($log->gps_latitude && $log->gps_longitude) ? "{$log->gps_latitude}, {$log->gps_longitude}" : $gpsPlotStr,
                'photo_url' => $photoUrl,
                'status' => $log->status ?? 'SUBMITTED',
                'is_verified' => $log->status === 'VERIFIED',
            ];
        })->values()->toArray();

        $legalInfo = $coop?->legal_information ?? [];
        $contactInfo = $coop?->contact_information ?? [];
        $cooperativeData = [
            'id' => $coop?->id,
            'name' => $coop?->legal_name ?? $coop?->display_name,
            'code' => $coop?->cooperative_code,
            'address' => $contactInfo['address'] ?? $coop?->address ?? null,
            'hotline' => $contactInfo['phone'] ?? $contactInfo['hotline'] ?? $coop?->phone_number ?? null,
            'email' => $contactInfo['email'] ?? $coop?->email ?? null,
            'province' => $contactInfo['province'] ?? $coop?->province ?? null,
            'representative' => $legalInfo['representative_name'] ?? $coop?->representative_name ?? null,
            'tax_code' => $legalInfo['tax_code'] ?? $coop?->tax_code ?? null,
        ];

        $productSpec = $linkedProduct?->specification ?? [];
        $productQuality = $linkedProduct?->quality_information ?? [];
        $productData = [
            'id' => $linkedProduct?->id,
            'code' => $linkedProduct?->product_code,
            'name' => $linkedProduct?->product_name ?? $season?->crop ?? $unit?->crop,
            'variety' => $season?->plan_information['variety'] ?? $productSpec['variety'] ?? $season?->crop,
            'seed_supplier' => $season?->seed_supplier,
            'seedling_standard_checklist' => $season?->seedling_standard_checklist,
            'puc_code' => $linkedProduct?->puc_code ?? $unit?->unit_code,
            'puc_quota_kg' => $season?->puc_quota_kg !== null ? (float) $season->puc_quota_kg : null,
            'puc_issuer' => $unit?->registration_information['puc_issuer'] ?? ($unit?->unit_code ? 'Cục Bảo vệ Thực vật' : null),
            'grade' => $harvest?->grade,
            'grade_a_kg' => $harvest ? (float) ($harvest->quality_information['grade_a_kg'] ?? ($harvest->grade === 'GRADE_A' ? $harvest->quantity : 0)) : null,
            'grade_b_kg' => $harvest ? (float) ($harvest->quality_information['grade_b_kg'] ?? ($harvest->grade === 'GRADE_B' ? $harvest->quantity : 0)) : null,
            'reject_kg' => $harvest ? (float) ($harvest->rejection_weight_kg ?? ($harvest->quality_information['reject_kg'] ?? ($harvest->grade === 'REJECT' ? $harvest->quantity : 0))) : null,
            'weighing_slip_code' => $harvest?->weighing_slip_code,
            'stage_number' => $harvest?->stage_number !== null ? (int) $harvest->stage_number : null,
            'brix_level' => $harvest?->brix_level !== null ? (float) $harvest->brix_level : null,
            'uniformity_rate' => $harvest?->uniformity_rate !== null ? (float) $harvest->uniformity_rate : null,
            'harvest_date' => $harvestDateStr,
            'expiry_date' => $lot->expiry_date ? $lot->expiry_date->format('Y-m-d') : ($linkedProduct?->expiry_date ? $linkedProduct->expiry_date->format('Y-m-d') : null),
            'packaging_spec' => $productSpec['packaging'] ?? $productSpec['packaging_spec'] ?? null,
            'storage_instructions' => $productQuality['storage_instructions'] ?? $productSpec['storage'] ?? null,
            'description' => $linkedProduct?->product_story ?? null,
            'image_url' => $productSpec['image_url'] ?? null,
            'ocop_status' => $linkedProduct?->ocop_status,
        ];

        $plotData = [
            'id' => $plot?->id,
            'plot_code' => $plot?->plot_code,
            'plot_name' => $plot?->land_relation['name'] ?? ($plot?->plot_code ? "Thửa đất {$plot->plot_code}" : null),
            'production_unit_name' => $unit?->name,
            'puc_code' => $unit?->unit_code,
            'greenhouse_type' => $plot?->greenhouse_type,
            'substrate_bag_count' => $plot?->substrate_bag_count !== null ? (int) $plot->substrate_bag_count : null,
            'planting_density_per_sqm' => $plot?->planting_density_per_sqm !== null ? (float) $plot->planting_density_per_sqm : null,
            'gps_coordinates' => $gpsPlotStr,
            'gps_latitude' => isset($plot?->land_relation['latitude']) ? (float) $plot->land_relation['latitude'] : null,
            'gps_longitude' => isset($plot?->land_relation['longitude']) ? (float) $plot->land_relation['longitude'] : null,
            'area_sqm' => $plot?->area !== null ? (float) $plot->area : null,
            'assigned_member' => $member?->full_name ? (mb_substr($member->full_name, 0, 1).'*** '.collect(explode(' ', trim($member->full_name)))->last()) : null,
            'soil_type' => $plot?->land_relation['soil_type'] ?? null,
        ];

        $gatePassed = $harvest?->kcs_gate_check['passed'] ?? null;
        $quickLabStatus = $harvest?->kcs_quick_lab['status'] ?? ($harvest?->kcs_quick_lab['test_result'] ?? null);
        $kcsData = [
            'gate_check' => $gatePassed === null ? null : ($gatePassed ? 'PASSED' : 'FAILED'),
            'phi_status' => $plot?->status === 'IN_QUARANTINE' ? 'IN_QUARANTINE' : ($gatePassed === true ? 'SAFE' : null),
            'days_since_last_spray' => $harvest?->days_since_last_spray !== null ? (int) $harvest->days_since_last_spray : null,
            'last_active_ingredient' => $harvest?->last_active_ingredient,
            'last_spray_date' => $harvest?->last_spray_date,
            'quick_lab' => $quickLabStatus,
            'lab_kit_code' => $harvest?->kcs_quick_lab['test_kit'] ?? ($harvest?->kcs_quick_lab['kit_code'] ?? null),
            'residue_ppm' => isset($harvest?->kcs_quick_lab['ppm']) ? (float) $harvest->kcs_quick_lab['ppm'] : (isset($harvest?->kcs_quick_lab['residue_ppm']) ? (float) $harvest->kcs_quick_lab['residue_ppm'] : null),
            'brix_level' => $harvest?->brix_level !== null ? (float) $harvest->brix_level : null,
            'uniformity_rate' => $harvest?->uniformity_rate !== null ? (float) $harvest->uniformity_rate : null,
            'inspection_date' => $harvest?->kcs_quick_lab['tested_at'] ?? $harvestDateStr,
            'inspector' => $harvest?->kcs_quick_lab['tester_name'] ?? null,
            'overall_status' => ($harvest?->grade === 'REJECT' || $quickLabStatus === 'LAB_REJECTED' || $gatePassed === false)
                ? 'REJECTED'
                : ($harvest?->kcs_status ?? ($gatePassed === true ? 'PASSED' : null)),
        ];

        $certifications = [];
        $vietgapInfo = $unit?->registration_information['vietgap'] ?? null;
        if (is_array($vietgapInfo) && !empty($vietgapInfo['cert_number'])) {
            $certifications[] = [
                'name' => 'Chứng nhận Thực hành Nông nghiệp Tốt (VietGAP)',
                'code' => $vietgapInfo['cert_number'],
                'issuer' => $vietgapInfo['issuer'] ?? null,
                'valid_until' => $vietgapInfo['valid_until'] ?? null,
                'badge_label' => 'VietGAP',
                'description' => 'Quy trình sản xuất an toàn theo tiêu chuẩn VietGAP TCVN 11892-1:2017',
            ];
        }

        $decision = $linkedProduct?->dossier?->finalDecision;
        $classificationMap = [
            'FIVE_STAR' => 5,
            '5_STAR' => 5,
            'FOUR_STAR' => 4,
            '4_STAR' => 4,
            'THREE_STAR' => 3,
            '3_STAR' => 3,
        ];
        $starRating = ($decision && isset($classificationMap[strtoupper((string) $decision->final_classification)]))
            ? $classificationMap[strtoupper((string) $decision->final_classification)]
            : ($linkedProduct?->ocop_status && preg_match('/([3-5])/', $linkedProduct->ocop_status, $m) ? (int) $m[1] : null);
        $decisionAuthority = is_array($decision?->authority_reference)
            ? ($decision->authority_reference['issued_authority'] ?? $decision->authority_reference['council_name'] ?? $decision->authority_reference['authority'] ?? null)
            : (is_string($decision?->authority_reference) ? $decision->authority_reference : null);
        $decisionValidUntil = $decision?->effective_date
            ? $decision->effective_date->copy()->addMonths(36)->format('Y-m-d')
            : ($decision?->decision_date ? $decision->decision_date->copy()->addMonths(36)->format('Y-m-d') : ($linkedProduct?->expiry_date ? $linkedProduct->expiry_date->format('Y-m-d') : null));

        if ($starRating !== null && ($decision || $linkedProduct?->decision_number)) {
            $certifications[] = [
                'name' => "Chứng nhận Sản phẩm OCOP {$starRating} Sao",
                'code' => $decision?->decision_number ?? $linkedProduct?->decision_number,
                'issuer' => $decisionAuthority ?? ($cooperativeData['province'] ? "UBND Tỉnh {$cooperativeData['province']}" : 'Hội đồng OCOP'),
                'valid_until' => $decisionValidUntil,
                'badge_label' => "OCOP {$starRating} Sao",
                'description' => "Sản phẩm được công nhận đạt hạng {$starRating} sao OCOP",
            ];
        }

        if ($unit?->unit_code) {
            $certifications[] = [
                'name' => 'Mã số Vùng trồng (PUC)',
                'code' => $unit->unit_code,
                'issuer' => $unit->registration_information['puc_issuer'] ?? 'Cục Bảo vệ Thực vật',
                'valid_until' => $unit->registration_information['puc_valid_until'] ?? null,
                'badge_label' => 'PUC Cục BVTV',
                'description' => $season?->puc_quota_kg ? "Mã số vùng trồng với hạn mức mùa vụ {$season->puc_quota_kg} kg" : 'Mã số vùng trồng đã đăng ký trên hệ thống',
            ];
        }

        $hashPayload = [
            'lot_code' => $lot->lot_code,
            'cooperative_code' => $coop?->cooperative_code,
            'puc_code' => $unit?->unit_code,
            'plot_code' => $plot?->plot_code,
            'national_cadastral_code' => $plot?->national_cadastral_code,
            'weighing_slip_code' => $harvest?->weighing_slip_code,
            'harvest_date' => $harvestDateStr,
            'quantity' => (float) $lot->quantity,
            'grade' => $harvest?->grade,
            'brix_level' => $productData['brix_level'],
            'uniformity_rate' => $productData['uniformity_rate'],
            'kcs_status' => $harvest?->kcs_status,
        ];

        $integrityHash = hash('sha256', json_encode($hashPayload, JSON_UNESCAPED_UNICODE));

        $coldChainData = [
            'harvest_ripeness_percent' => $harvest?->harvest_ripeness_percent !== null ? (float) $harvest->harvest_ripeness_percent : null,
            'cutting_tool_sterilized' => $harvest?->cutting_tool_sterilized !== null ? (bool) $harvest->cutting_tool_sterilized : null,
            'stem_length_cm' => $harvest?->stem_length_cm !== null ? (float) $harvest->stem_length_cm : null,
            'crate_layer_count' => $harvest?->crate_layer_count !== null ? (int) $harvest->crate_layer_count : null,
            'transport_duration_hours' => $harvest?->transport_duration_hours !== null ? (float) $harvest->transport_duration_hours : null,
            'cold_storage_temp_c' => $harvest?->cold_storage_temp_c !== null ? (float) $harvest->cold_storage_temp_c : null,
            'cold_storage_humidity_percent' => $harvest?->cold_storage_humidity_percent !== null ? (float) $harvest->cold_storage_humidity_percent : null,
            'is_standard_compliant' => $harvest?->cold_storage_temp_c !== null ? ($harvest->cold_storage_temp_c <= 12.0) : null,
        ];

        return [
            'lot_code' => $lot->lot_code,
            'lot_id' => $lot->id,
            'gtin' => $lot->gtin ?? $linkedProduct?->gtin_barcode,
            'expiry_date' => $productData['expiry_date'],
            'quantity' => (float) $lot->quantity,
            'unit' => $lot->unit,
            'status' => $lot->status,
            'is_recalled' => $lot->status === 'RECALLED',
            'recalled_at' => $lot->recalled_at?->toIso8601String(),
            'recall_reason' => $lot->recall_reason,
            'transformation_type' => $lot->transformation_type ?? 'DIRECT',
            'tare_loss_kg' => (float) ($lot->tare_loss_kg ?? 0),
            'cooperative' => $cooperativeData,
            'product' => $productData,
            'plot' => $plotData,
            'farming_journey' => $farmingJourney,
            'kcs_inspection' => $kcsData,
            'cold_chain' => $coldChainData,
            'certifications' => $certifications,
            'integrity_hash' => $integrityHash,
            'qr_verify_url' => url("/trace/{$lot->lot_code}"),
        ];
    }

    /**
     * Kích hoạt Thu hồi khẩn cấp lô sản phẩm (VietGAP TCVN 11892-1:2017 Mục 4.10)
     */
    public function recallLot(string $id, string $reason, string $userId): LotModel
    {
        $lot = $this->getLotById($id);

        if ($lot->status === 'RECALLED') {
            throw new DomainException('Lô sản phẩm đã ở trạng thái thu hồi', 'ALREADY_RECALLED', null, 400);
        }

        $before = $lot->toArray();

        $lot->update([
            'status' => 'RECALLED',
            'recalled_at' => now(),
            'recalled_by' => $userId,
            'recall_reason' => $reason,
        ]);

        $coopId = $lot->harvest?->cropSeason?->productionUnit?->cooperative_id;

        $this->auditService->log(
            action: 'LOT_RECALLED',
            entityType: 'Lot',
            entityId: $lot->id,
            before: $before,
            after: $lot->toArray(),
            cooperativeId: $coopId
        );

        // Cascade recall downstream child lots across all generations via BFS (TCVN 12850:2019 & VietGAP TCVN 11892-1:2017 Mục 4.10)
        $recalledAt = now();
        $queue = [$lot->id];
        $visited = [$lot->id => true];

        while (!empty($queue)) {
            $parentId = array_shift($queue);
            $childLots = LotModel::where('parent_lot_id', $parentId)->get();

            foreach ($childLots as $child) {
                if (isset($visited[$child->id])) {
                    continue;
                }
                $visited[$child->id] = true;
                $queue[] = $child->id;

                if ($child->status === 'RECALLED') {
                    continue;
                }

                $childBefore = $child->toArray();
                $child->update([
                    'status' => 'RECALLED',
                    'recalled_at' => $recalledAt,
                    'recalled_by' => $userId,
                    'recall_reason' => "Thu hồi dây chuyền theo lô gốc [{$lot->lot_code}]: {$reason}",
                ]);

                $this->auditService->log(
                    action: 'LOT_CASCADE_RECALLED',
                    entityType: 'Lot',
                    entityId: $child->id,
                    before: $childBefore,
                    after: $child->toArray(),
                    cooperativeId: $coopId
                );
            }
        }

        return $lot->fresh(['harvest.cropSeason.productionUnit', 'harvest.plot']);
    }

    /**
     * Chia tách Lô thô thu hoạch thành các Lô thành phẩm thương phẩm đóng gói kèm hao hụt sơ chế
     */
    public function splitLot(string $lotId, array $splitItems, float $tareLossKg = 0, ?string $userId = null): array
    {
        $parentLot = $this->getLotById($lotId);

        if ($parentLot->status === 'RECALLED') {
            throw new DomainException('Không thể chia tách lô hàng đang bị thu hồi', 'CANNOT_SPLIT_RECALLED_LOT', null, 400);
        }

        $totalAllocated = array_sum(array_column($splitItems, 'quantity'));
        $totalProjected = round($totalAllocated + $tareLossKg, 4);
        $parentQty = round((float) $parentLot->quantity, 4);

        if ($totalProjected !== $parentQty) {
            throw new DomainException("Tổng sản lượng chia tách ({$totalAllocated} kg) + hao hụt ({$tareLossKg} kg) = {$totalProjected} kg phải khớp chính xác với khối lượng lô cha ({$parentQty} kg)", 'MASS_BALANCE_MISMATCH', null, 400);
        }

        return DB::transaction(function () use ($parentLot, $splitItems, $tareLossKg) {
            $childLots = [];

            foreach ($splitItems as $idx => $item) {
                $subSeq = str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT);
                $childLotCode = "{$parentLot->lot_code}-P{$subSeq}";
                $pkgType = $item['packaging_type'] ?? 'PACKED_BOX';

                $child = LotModel::create([
                    'id' => (string) Str::uuid(),
                    'lot_code' => $childLotCode,
                    'harvest_id' => $parentLot->harvest_id,
                    'quantity' => (float) $item['quantity'],
                    'unit' => $parentLot->unit,
                    'status' => 'PACKED',
                    'gtin' => $parentLot->gtin,
                    'expiry_date' => $parentLot->expiry_date,
                    'parent_lot_id' => $parentLot->id,
                    'transformation_type' => 'SPLIT',
                    'source_information' => array_merge($parentLot->source_information ?? [], [
                        'packaging_type' => $pkgType,
                        'package_unit_weight' => $item['package_unit_weight'] ?? 1.0,
                        'package_count' => $item['package_count'] ?? (int) $item['quantity'],
                        'split_from_lot' => $parentLot->lot_code,
                    ]),
                ]);

                LotTransformationModel::create([
                    'id' => (string) Str::uuid(),
                    'parent_lot_id' => $parentLot->id,
                    'child_lot_id' => $child->id,
                    'allocated_quantity' => (float) $item['quantity'],
                    'notes' => $item['notes'] ?? "Đóng gói {$pkgType}",
                ]);

                $childLots[] = $child;
            }

            // Update parent lot status to TRANSFORMED
            $parentLot->update([
                'status' => 'TRANSFORMED',
                'tare_loss_kg' => $tareLossKg,
            ]);

            return $childLots;
        });
    }
}
