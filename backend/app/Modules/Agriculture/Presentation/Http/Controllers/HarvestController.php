<?php

namespace Modules\Agriculture\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Agriculture\Application\DTOs\CreateHarvestDTO;
use Modules\Agriculture\Application\DTOs\UpdateHarvestDTO;
use Modules\Agriculture\Application\Services\HarvestService;
use Modules\Agriculture\Application\Services\HarvestSettlementService;
use Modules\Agriculture\Presentation\Http\Requests\CreateHarvestRequest;
use Modules\Agriculture\Presentation\Http\Requests\UpdateHarvestRequest;
use Modules\Agriculture\Presentation\Http\Resources\HarvestResource;

class HarvestController extends BaseController
{
    public function __construct(private readonly HarvestService $harvestService) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem thông tin thu hoạch', status: 403);
        }

        $filters = $request->only(['crop_season_id', 'plot_id', 'date_from', 'date_to']);
        $perPage = (int) $request->input('per_page', 15);
        $sort = (string) $request->input('sort', '-harvest_date');

        $paginator = $this->harvestService->listHarvests($filters, $perPage, $sort);

        return ApiResponse::success(
            data: HarvestResource::collection($paginator->items()),
            message: 'Lấy danh sách thu hoạch nông sản thành công',
            meta: [
                'page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ]
        );
    }

    public function show(string $id): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem chi tiết bản ghi thu hoạch', status: 403);
        }

        $harvest = $this->harvestService->getHarvestById($id);

        return ApiResponse::success(
            data: new HarvestResource($harvest),
            message: 'Lấy chi tiết bản ghi thu hoạch thành công'
        );
    }

    public function store(CreateHarvestRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền ghi nhận thu hoạch mới', status: 403);
        }

        $dto = new CreateHarvestDTO(
            cropSeasonId: $request->input('crop_season_id'),
            plotId: $request->input('plot_id'),
            harvestDate: $request->input('harvest_date'),
            quantity: (float) $request->input('quantity'),
            unit: $request->input('unit'),
            qualityInformation: $request->input('quality_information'),
            kcsStatus: $request->input('kcs_status', 'PENDING_KCS'),
            kcsGateCheck: $request->input('kcs_gate_check'),
            kcsQuickLab: $request->input('kcs_quick_lab'),
            grade: $request->input('grade', 'GRADE_B'),
            brixLevel: $request->has('brix_level') ? (float) $request->input('brix_level') : null,
            uniformityRate: $request->has('uniformity_rate') ? (float) $request->input('uniformity_rate') : null,
            gradeAKg: $request->has('grade_a_kg') ? (float) $request->input('grade_a_kg') : null,
            gradeBKg: $request->has('grade_b_kg') ? (float) $request->input('grade_b_kg') : null,
            rejectKg: $request->has('reject_kg') ? (float) $request->input('reject_kg') : null,
            stageNumber: $request->has('stage_number') ? (int) $request->input('stage_number') : null,
            weighingSlipCode: $request->input('weighing_slip_code'),
            rejectionWeightKg: $request->has('rejection_weight_kg') ? (float) $request->input('rejection_weight_kg') : null,
            scaleSlipPhotoUrl: $request->input('scale_slip_photo_url'),
            harvestRipenessPercent: $request->has('harvest_ripeness_percent') ? (float) $request->input('harvest_ripeness_percent') : null,
            cuttingToolSterilized: $request->has('cutting_tool_sterilized') ? (bool) $request->input('cutting_tool_sterilized') : null,
            stemLengthCm: $request->has('stem_length_cm') ? (float) $request->input('stem_length_cm') : null,
            crateLayerCount: $request->has('crate_layer_count') ? (int) $request->input('crate_layer_count') : null,
            transportDurationHours: $request->has('transport_duration_hours') ? (float) $request->input('transport_duration_hours') : null,
            coldStorageTempC: $request->has('cold_storage_temp_c') ? (float) $request->input('cold_storage_temp_c') : null,
            coldStorageHumidityPercent: $request->has('cold_storage_humidity_percent') ? (float) $request->input('cold_storage_humidity_percent') : null
        );

        $harvest = $this->harvestService->createHarvest($dto);

        return ApiResponse::success(
            data: new HarvestResource($harvest),
            message: 'Ghi nhận thu hoạch nông sản thành công',
            status: 201
        );
    }

    public function update(string $id, UpdateHarvestRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền cập nhật thông tin thu hoạch', status: 403);
        }

        $dto = new UpdateHarvestDTO(
            harvestDate: $request->input('harvest_date'),
            quantity: $request->has('quantity') ? (float) $request->input('quantity') : null,
            unit: $request->input('unit'),
            qualityInformation: $request->input('quality_information'),
            kcsStatus: $request->input('kcs_status'),
            kcsGateCheck: $request->input('kcs_gate_check'),
            kcsQuickLab: $request->input('kcs_quick_lab'),
            grade: $request->input('grade'),
            brixLevel: $request->has('brix_level') ? (float) $request->input('brix_level') : null,
            uniformityRate: $request->has('uniformity_rate') ? (float) $request->input('uniformity_rate') : null,
            gradeAKg: $request->has('grade_a_kg') ? (float) $request->input('grade_a_kg') : null,
            gradeBKg: $request->has('grade_b_kg') ? (float) $request->input('grade_b_kg') : null,
            rejectKg: $request->has('reject_kg') ? (float) $request->input('reject_kg') : null,
            stageNumber: $request->has('stage_number') ? (int) $request->input('stage_number') : null,
            weighingSlipCode: $request->input('weighing_slip_code'),
            rejectionWeightKg: $request->has('rejection_weight_kg') ? (float) $request->input('rejection_weight_kg') : null
        );

        $harvest = $this->harvestService->updateHarvest($id, $dto);

        return ApiResponse::success(
            data: new HarvestResource($harvest),
            message: 'Cập nhật thông tin thu hoạch thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.DELETE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xóa bản ghi thu hoạch', status: 403);
        }

        $this->harvestService->deleteHarvest($id);

        return ApiResponse::success(
            data: ['id' => $id],
            message: 'Đã xóa lệnh thu hoạch và thu hồi mã lô GS1 nháp thành công'
        );
    }

    public function gateCheck(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thực hiện kiểm tra cổng thu hoạch', status: 403);
        }

        $validated = $request->validate([
            'harvest_date' => 'nullable|date',
            'note' => 'nullable|string|max:1000',
            'inspector_name' => 'nullable|string|max:255',
            'vehicle_plate' => 'nullable|string|max:50',
            'packaging_clean' => 'nullable|boolean',
            'temperature_c' => 'nullable|numeric|between:-20,60',
            'checked_at' => 'nullable|date',
        ]);

        $harvest = $this->harvestService->gateCheck($id, $validated);

        return ApiResponse::success(
            data: new HarvestResource($harvest),
            message: 'Kiểm tra Gate Check cổng nông trường hoàn tất thành công'
        );
    }

    public function quickLab(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền cập nhật kết quả kiểm nghiệm lab', status: 403);
        }

        $validated = $request->validate([
            'status' => 'nullable|string|in:LAB_PASSED,LAB_REJECTED',
            'test_result' => 'nullable|string|in:LAB_PASSED,LAB_REJECTED',
            'test_kit' => 'nullable|string|max:100',
            'kit_code' => 'nullable|string|max:100',
            'ppm' => 'nullable|numeric|min:0|max:1000',
            'residue_ppm' => 'nullable|numeric|min:0|max:1000',
            'active_substances_tested' => 'nullable|array|max:30',
            'active_substances_tested.*' => 'string|max:150',
            'tested_at' => 'nullable|date',
            'tester_name' => 'nullable|string|max:255',
            'note' => 'nullable|string|max:1000',
        ]);

        $harvest = $this->harvestService->quickLab($id, $validated);

        return ApiResponse::success(
            data: new HarvestResource($harvest),
            message: 'Ghi nhận kết quả Quick Lab thành công'
        );
    }

    public function grading(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền phân loại phẩm cấp thu hoạch', status: 403);
        }

        $validated = $request->validate([
            'grade_a_kg' => 'nullable|numeric|min:0',
            'grade_b_kg' => 'nullable|numeric|min:0',
            'reject_kg' => 'nullable|numeric|min:0',
            'brix_level' => 'nullable|numeric|min:0|max:100',
            'uniformity_rate' => 'nullable|numeric|min:0|max:100',
            'brix' => 'nullable|numeric|min:0|max:100',
            'uniformity_percent' => 'nullable|numeric|min:0|max:100',
            'grader_name' => 'nullable|string|max:255',
            'note' => 'nullable|string|max:1000',
        ]);

        $harvest = $this->harvestService->grading($id, $validated);

        return ApiResponse::success(
            data: new HarvestResource($harvest),
            message: 'Phân loại phẩm cấp nông sản hoàn tất thành công'
        );
    }

    public function settleSeason(Request $request, HarvestSettlementService $settlementService): JsonResponse
    {
        if (!Gate::allows('FINANCE.CREATE') && !Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền tài chính để thực hiện quyết toán mùa vụ nông sản', status: 403);
        }

        $request->validate([
            'season_id' => ['required', 'uuid', 'exists:crop_seasons,id'],
            'member_id' => ['required', 'uuid', 'exists:members,id'],
            'grade_a_price' => ['nullable', 'numeric', 'min:0'],
            'grade_b_price' => ['nullable', 'numeric', 'min:0'],
            'service_fee_rate' => ['nullable', 'numeric', 'between:0,1'],
            'fund_channel' => ['nullable', 'string', 'in:CASH_111,BANK_112,PAYABLE_336'],
        ]);

        $result = $settlementService->settleSeasonHarvests(
            seasonId: $request->input('season_id'),
            memberId: $request->input('member_id'),
            gradeAPrice: $request->filled('grade_a_price') ? (float) $request->input('grade_a_price') : 35000,
            gradeBPrice: $request->filled('grade_b_price') ? (float) $request->input('grade_b_price') : 25000,
            serviceFeeRate: $request->filled('service_fee_rate') ? (float) $request->input('service_fee_rate') : 0.025,
            fundChannel: $request->input('fund_channel', 'CASH_111')
        );

        return ApiResponse::success(
            data: $result,
            message: 'Quyết toán sản lượng thu hoạch và cấn trừ nợ thành công'
        );
    }

    public function settleSeasonBatch(Request $request, HarvestSettlementService $settlementService): JsonResponse
    {
        if (!Gate::allows('FINANCE.CREATE') && !Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền tài chính để thực hiện quyết toán hàng loạt mùa vụ', status: 403);
        }

        $validated = $request->validate([
            'season_id' => ['required', 'uuid', 'exists:crop_seasons,id'],
            'member_ids' => ['required', 'array', 'min:1', 'max:50'],
            'member_ids.*' => ['required', 'uuid', 'exists:members,id'],
            'grade_a_price' => ['nullable', 'numeric', 'min:0'],
            'grade_b_price' => ['nullable', 'numeric', 'min:0'],
            'service_fee_rate' => ['nullable', 'numeric', 'between:0,1'],
            'fund_channel' => ['nullable', 'string', 'in:CASH_111,BANK_112,PAYABLE_336'],
        ]);

        $result = $settlementService->settleSeasonBatch(
            seasonId: $validated['season_id'],
            memberIds: $validated['member_ids'],
            gradeAPrice: isset($validated['grade_a_price']) ? (float) $validated['grade_a_price'] : 35000,
            gradeBPrice: isset($validated['grade_b_price']) ? (float) $validated['grade_b_price'] : 25000,
            serviceFeeRate: isset($validated['service_fee_rate']) ? (float) $validated['service_fee_rate'] : 0.025,
            fundChannel: $validated['fund_channel'] ?? 'CASH_111'
        );

        $okCount = $result['totals']['succeeded_count'];
        $failCount = $result['totals']['failed_count'];

        return ApiResponse::success(
            data: $result,
            message: $failCount > 0
                ? "Quyết toán hàng loạt hoàn tất: {$okCount} xã viên thành công, {$failCount} xã viên chưa thể chốt."
                : "Quyết toán hàng loạt thành công cho {$okCount} xã viên!"
        );
    }

    public function listSettlements(Request $request, HarvestSettlementService $settlementService): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem lịch sử quyết toán mùa vụ', status: 403);
        }

        $filters = $request->only(['crop_season_id', 'member_id', 'date_from', 'date_to', 'year', 'status', 'search']);
        $settlements = $settlementService->listSeasonSettlements($filters);

        return ApiResponse::success(
            data: $settlements,
            message: 'Lấy danh sách các đợt quyết toán mùa vụ thành công'
        );
    }

    public function auditQuota(string $id, Request $request): JsonResponse
    {
        $actor = auth()->user();
        $isBoardOrSupervisor = $actor && method_exists($actor, 'hasRole') && (
            $actor->hasRole('HTX_SUPERVISOR')
            || $actor->hasRole('HTX_OWNER')
            || $actor->hasRole('SYSTEM_ADMIN')
            || $actor->hasRole('AUDITOR')
        );
        $hasAuditAccess = Gate::allows('AGRICULTURE.QUOTA.AUDIT')
            || ($isBoardOrSupervisor && (Gate::allows('AGRICULTURE.READ') || Gate::allows('AGRICULTURE.UPDATE')))
            || (Gate::allows('FINANCE.TRANSACTION.APPROVE') && Gate::allows('AGRICULTURE.UPDATE'));

        if (!$hasAuditAccess) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Ban Kiểm Soát (BKS) hoặc Chủ tịch HTX mới có quyền đối soát sản lượng vượt trần sinh thái', status: 403);
        }

        $request->validate([
            'status' => ['required', 'string', 'in:APPROVED,REJECTED,NEEDS_RECONCILIATION'],
            'note' => ['nullable', 'string', 'max:500'],
        ]);

        $harvest = $this->harvestService->auditQuota(
            id: $id,
            status: $request->input('status'),
            note: $request->input('note')
        );

        return ApiResponse::success(
            data: new HarvestResource($harvest),
            message: 'Cập nhật kết quả đối soát sản lượng trần thành công'
        );
    }

    public function settleSupplemental(string $id, Request $request, HarvestSettlementService $settlementService): JsonResponse
    {
        if (!Gate::allows('FINANCE.CREATE') && !Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền tài chính để quyết toán bổ sung sản lượng vượt trần', status: 403);
        }

        $request->validate([
            'grade_a_price' => ['nullable', 'numeric', 'min:0'],
            'grade_b_price' => ['nullable', 'numeric', 'min:0'],
            'service_fee_rate' => ['nullable', 'numeric', 'between:0,1'],
            'fund_channel' => ['nullable', 'string', 'in:CASH_111,BANK_112,PAYABLE_336'],
        ]);

        $result = $settlementService->settleSupplementalWithheldHarvest(
            harvestId: $id,
            gradeAPrice: $request->filled('grade_a_price') ? (float) $request->input('grade_a_price') : null,
            gradeBPrice: $request->filled('grade_b_price') ? (float) $request->input('grade_b_price') : null,
            serviceFeeRate: $request->filled('service_fee_rate') ? (float) $request->input('service_fee_rate') : 0.025,
            fundChannel: $request->input('fund_channel', 'CASH_111')
        );

        return ApiResponse::success(
            data: $result,
            message: 'Quyết toán bổ sung sản lượng vượt trần sau khi BKS phê duyệt thành công'
        );
    }

    public function harvestWindow(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền truy vấn thông tin mùa vụ', status: 403);
        }

        $request->validate([
            'plot_id' => 'required',
            'season_id' => 'required',
        ]);

        $window = $this->harvestService->calculateHarvestWindow(
            (string) $request->input('plot_id'),
            (string) $request->input('season_id')
        );

        return ApiResponse::success(
            data: $window,
            message: 'Tính toán cửa sổ thu hoạch thành công'
        );
    }
}
