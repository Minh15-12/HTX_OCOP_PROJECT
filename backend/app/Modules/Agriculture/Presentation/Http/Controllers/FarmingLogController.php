<?php

namespace Modules\Agriculture\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Agriculture\Application\DTOs\CreateFarmingLogDTO;
use Modules\Agriculture\Application\DTOs\UpdateFarmingLogDTO;
use Modules\Agriculture\Application\Services\FarmingLogAttachmentService;
use Modules\Agriculture\Application\Services\FarmingLogCorrectionService;
use Modules\Agriculture\Application\Services\FarmingLogService;
use Modules\Agriculture\Application\Services\TankMixCompatibilityService;
use Modules\Agriculture\Presentation\Http\Requests\BatchVerifyFarmingLogsRequest;
use Modules\Agriculture\Presentation\Http\Requests\CheckTankMixCompatibilityRequest;
use Modules\Agriculture\Presentation\Http\Requests\CorrectFarmingLogRequest;
use Modules\Agriculture\Presentation\Http\Requests\CreateFarmingLogAmendmentRequest;
use Modules\Agriculture\Presentation\Http\Requests\CreateFarmingLogRequest;
use Modules\Agriculture\Presentation\Http\Requests\RejectFarmingLogRequest;
use Modules\Agriculture\Presentation\Http\Requests\UpdateFarmingLogRequest;
use Modules\Agriculture\Presentation\Http\Requests\VerifyFarmingLogRequest;
use Modules\Agriculture\Presentation\Http\Requests\VoidFarmingLogRequest;
use Modules\Agriculture\Presentation\Http\Resources\FarmingLogAmendmentResource;
use Modules\Agriculture\Presentation\Http\Resources\FarmingLogResource;
use Modules\Cooperative\Application\Services\TenantContext;

class FarmingLogController extends BaseController
{
    public function __construct(
        private readonly FarmingLogService $logService,
        private readonly TankMixCompatibilityService $compatibilityService,
        private readonly FarmingLogCorrectionService $correctionService,
        private readonly FarmingLogAttachmentService $attachmentService
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem nhật ký canh tác', status: 403);
        }

        $filters = $request->only([
            'search',
            'crop_season_id',
            'plot_id',
            'activity_type',
            'status',
            'is_backdated',
            'ics_risk_tier',
            'compatibility_status',
            'performed_by',
            'has_duplicate_photo',
            'is_external_purchase',
            'date_from',
            'date_to',
        ]);
        $perPage = (int) $request->input('per_page', 15);
        $sort = (string) $request->input('sort', '-activity_date');

        $paginator = $this->logService->listLogs($filters, $perPage, $sort);

        return ApiResponse::success(
            data: FarmingLogResource::collection($paginator->items()),
            message: 'Lấy nhật ký canh tác thành công',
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
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem chi tiết nhật ký canh tác', status: 403);
        }

        $log = $this->logService->getLogById($id);

        return ApiResponse::success(
            data: new FarmingLogResource($log),
            message: 'Lấy thông tin nhật ký canh tác thành công'
        );
    }

    public function pendingSummary(): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem tổng hợp nhật ký chờ hậu kiểm', status: 403);
        }

        return ApiResponse::success(
            data: $this->logService->getPendingSummary(),
            message: 'Lấy thống kê nhật ký ngoài đồng chờ hậu kiểm thành công'
        );
    }

    public function memberIssuedMaterials(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ') && !Gate::allows('FARMING_LOG.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem danh sách vật tư đã xuất kho', status: 403);
        }

        $cropSeasonId = $request->filled('crop_season_id') ? (string) $request->input('crop_season_id') : null;
        $plotId = $request->filled('plot_id') ? (string) $request->input('plot_id') : null;

        return ApiResponse::success(
            data: $this->logService->getMemberIssuedMaterials($cropSeasonId, $plotId),
            message: 'Lấy danh sách vật tư HTX đã xuất kho cho xã viên thành công'
        );
    }

    public function store(CreateFarmingLogRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.CREATE') && !Gate::allows('FARMING_LOG.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền ghi nhật ký canh tác mới', status: 403);
        }

        $dto = new CreateFarmingLogDTO(
            cropSeasonId: $request->input('crop_season_id'),
            plotId: $request->input('plot_id'),
            activityType: $request->input('activity_type'),
            activityDate: $request->input('activity_date'),
            description: $request->input('description'),
            performedBy: $request->input('performed_by'),
            attachmentReference: $request->input('attachment_reference'),
            materialId: $request->input('material_id'),
            materialBatchNumber: $request->input('material_batch_number'),
            quantityApplied: $request->filled('quantity_applied') ? (float) $request->input('quantity_applied') : null,
            unit: $request->input('unit'),
            phiDays: $request->filled('phi_days') ? (int) $request->input('phi_days') : null,
            gpsLatitude: ($request->input('gps_latitude') ?? $request->input('gps_lat')) !== null ? (float) ($request->input('gps_latitude') ?? $request->input('gps_lat')) : null,
            gpsLongitude: ($request->input('gps_longitude') ?? $request->input('gps_lng')) !== null ? (float) ($request->input('gps_longitude') ?? $request->input('gps_lng')) : null,
            fertigationMethod: $request->input('fertigation_method'),
            ecSolution: $request->filled('ec_solution') ? (float) $request->input('ec_solution') : null,
            ecDrain: $request->filled('ec_drain') ? (float) $request->input('ec_drain') : null,
            phSolution: $request->filled('ph_solution') ? (float) $request->input('ph_solution') : null,
            tankComposition: $request->input('tank_composition'),
            pestTarget: $request->input('pest_target'),
            pestDensity: $request->input('pest_density'),
            activeIngredient: $request->input('active_ingredient'),
            resistanceGroup: $request->input('resistance_group'),
            materialLotNumber: $request->input('material_lot_number'),
            materialExportSlipCode: $request->input('material_export_slip_code'),
            biocontrolAgentName: $request->input('biocontrol_agent_name'),
            biocontrolReleaseRate: $request->input('biocontrol_release_rate'),
            waterVolumeLiters: $request->filled('water_volume_liters') ? (float) $request->input('water_volume_liters') : null,
            applicationEquipment: $request->input('application_equipment'),
            clientUuid: $request->input('client_uuid'),
            items: $request->input('items'),
            voiceRawText: $request->input('voice_raw_text'),
            status: $request->input('status'),
            isExternalPurchase: $request->boolean('is_external_purchase', false),
            materialName: $request->input('material_name'),
            conflictAcknowledged: $request->boolean('conflict_acknowledged', false),
            conflictAcknowledgementNote: $request->input('conflict_acknowledgement_note'),
            clientCapturedAt: $request->input('client_captured_at')
        );

        $log = $this->logService->createLog($dto);

        return ApiResponse::success(
            data: new FarmingLogResource($log),
            message: 'Ghi nhật ký canh tác thành công',
            status: 201
        );
    }

    public function update(string $id, UpdateFarmingLogRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền cập nhật nhật ký canh tác', status: 403);
        }

        $dto = new UpdateFarmingLogDTO(
            activityType: $request->input('activity_type'),
            activityDate: $request->input('activity_date'),
            description: $request->input('description'),
            performedBy: $request->input('performed_by'),
            attachmentReference: $request->input('attachment_reference'),
            materialId: $request->input('material_id'),
            materialBatchNumber: $request->input('material_batch_number'),
            quantityApplied: $request->filled('quantity_applied') ? (float) $request->input('quantity_applied') : null,
            unit: $request->input('unit'),
            phiDays: $request->filled('phi_days') ? (int) $request->input('phi_days') : null,
            gpsLatitude: $request->filled('gps_latitude') ? (float) $request->input('gps_latitude') : null,
            gpsLongitude: $request->filled('gps_longitude') ? (float) $request->input('gps_longitude') : null,
            items: $request->has('items') ? $request->input('items') : null,
            activeIngredient: $request->input('active_ingredient'),
            resistanceGroup: $request->input('resistance_group'),
            materialLotNumber: $request->input('material_lot_number'),
            materialExportSlipCode: $request->input('material_export_slip_code'),
            waterVolumeLiters: $request->filled('water_volume_liters') ? (float) $request->input('water_volume_liters') : null,
            isExternalPurchase: $request->has('is_external_purchase') ? $request->boolean('is_external_purchase') : null,
            fertigationMethod: $request->input('fertigation_method'),
            ecSolution: $request->filled('ec_solution') ? (float) $request->input('ec_solution') : null,
            ecDrain: $request->filled('ec_drain') ? (float) $request->input('ec_drain') : null,
            phSolution: $request->filled('ph_solution') ? (float) $request->input('ph_solution') : null,
            tankComposition: $request->has('tank_composition') ? $request->input('tank_composition') : null,
            pestTarget: $request->input('pest_target'),
            pestDensity: $request->input('pest_density'),
            biocontrolAgentName: $request->input('biocontrol_agent_name'),
            biocontrolReleaseRate: $request->input('biocontrol_release_rate')
        );

        $log = $this->logService->updateLog($id, $dto);

        return ApiResponse::success(
            data: new FarmingLogResource($log),
            message: 'Cập nhật nhật ký canh tác thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.DELETE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xóa nhật ký canh tác', status: 403);
        }

        $this->logService->deleteLog($id);

        return ApiResponse::success(
            data: ['id' => $id],
            message: 'Xóa nhật ký canh tác thành công'
        );
    }

    /**
     * Thẩm định nhật ký canh tác (Hệ thống Kiểm soát Nội bộ - ICS)
     */
    public function verify(string $id, VerifyFarmingLogRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thẩm định nhật ký canh tác', status: 403);
        }

        $log = $this->logService->verifyLog(
            id: $id,
            verifierId: auth()->id(),
            notes: $request->input('notes'),
            dismissedChecks: $request->input('dismissed_checks')
        );

        return ApiResponse::success(
            data: new FarmingLogResource($log),
            message: 'Đã thẩm định và xác nhận nhật ký canh tác hợp lệ'
        );
    }

    /**
     * Từ chối nhật ký canh tác (Yêu cầu giải trình)
     */
    public function reject(string $id, RejectFarmingLogRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền từ chối nhật ký canh tác', status: 403);
        }

        $log = $this->logService->rejectLog($id, auth()->id(), $request->input('rejection_reason'));

        return ApiResponse::success(
            data: new FarmingLogResource($log),
            message: 'Đã từ chối nhật ký canh tác và yêu cầu giải trình'
        );
    }

    /**
     * Thu hồi thẩm định nhật ký canh tác (ICS Unverify)
     */
    public function unverify(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thu hồi thẩm định nhật ký canh tác', status: 403);
        }

        $log = $this->logService->unverifyLog($id, auth()->id(), $request->input('reason'));

        return ApiResponse::success(
            data: new FarmingLogResource($log),
            message: 'Đã thu hồi thẩm định nhật ký canh tác'
        );
    }

    /**
     * Đồng bộ ngoại tuyến hàng loạt (Offline PWA Sync)
     */
    public function batchSync(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.CREATE') && !Gate::allows('FARMING_LOG.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền ghi nhận đồng bộ nhật ký canh tác', status: 403);
        }

        $logs = $request->input('logs', []);
        if (!is_array($logs) || empty($logs)) {
            return ApiResponse::error('INVALID_PAYLOAD', 'Danh sách nhật ký cần đồng bộ không hợp lệ', status: 422);
        }

        $results = $this->logService->batchSync($logs);

        return ApiResponse::success(
            data: $results,
            message: 'Đã xử lý đồng bộ '.count($results).' bản ghi nhật ký ngoại tuyến'
        );
    }

    /**
     * Lấy danh mục 31 hoạt chất cấm theo Thông tư 75/2025/TT-BNNMT
     */
    public function bannedPesticides(): JsonResponse
    {
        $list = $this->logService->getBannedPesticides();

        return ApiResponse::success(
            data: $list,
            message: 'Danh mục hoạt chất thuốc BVTV cấm sử dụng theo Thông tư 75/2025/TT-BNNMT'
        );
    }

    /**
     * Kiểm tra tương thích phối trộn Tank-Mix 2 tầng + lịch sử thửa đất trước khi phun/ghi sổ
     */
    public function checkCompatibility(CheckTankMixCompatibilityRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.CREATE') && !Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền kiểm tra tương thích phối trộn thuốc BVTV', status: 403);
        }

        $rawItems = $request->input('items', []);

        $tenantContext = app(TenantContext::class);
        $cooperativeId = $tenantContext->hasTenant()
            ? $tenantContext->getCooperativeId()
            : auth()->user()?->cooperative_id;

        $result = $this->compatibilityService->evaluate(
            items: is_array($rawItems) ? $rawItems : [],
            plotId: $request->input('plot_id'),
            activityDate: $request->input('activity_date'),
            cooperativeId: $cooperativeId,
            activityType: (string) $request->input('activity_type', 'SPRAYING')
        );

        return ApiResponse::success(
            data: $result,
            message: 'Đánh giá tương thích bình phun thành công'
        );
    }

    /**
     * Duyệt hàng loạt có kiểm soát cho các nhật ký Luồng Xanh (Guarded Batch Verify)
     */
    public function batchVerify(BatchVerifyFarmingLogsRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền duyệt hàng loạt nhật ký canh tác', status: 403);
        }

        $result = $this->logService->batchVerifyLogs(
            logIds: $request->input('log_ids', []),
            spotCheckedIds: $request->input('spot_checked_ids', []),
            verifierId: auth()->id(),
            notes: $request->input('notes')
        );

        return ApiResponse::success(
            data: $result,
            message: "Đã thẩm định hàng loạt {$result['verified_count']} nhật ký Luồng Xanh thành công"
        );
    }

    /**
     * Xã viên / Kỹ sư sửa và gửi lại nhật ký trước thu hoạch (Revision & Resubmit)
     */
    public function correct(string $id, CorrectFarmingLogRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE') && !Gate::allows('AGRICULTURE.CREATE') && !Gate::allows('FARMING_LOG.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền chỉnh sửa giải trình nhật ký canh tác', status: 403);
        }

        $log = $this->correctionService->correctAndResubmitLog($id, $request->validated(), auth()->id());

        return ApiResponse::success(
            data: new FarmingLogResource($log),
            message: 'Đã lưu phiên bản chỉnh sửa và gửi lại hậu kiểm ICS thành công'
        );
    }

    /**
     * Đánh dấu hủy nhật ký nhầm lẫn trước thu hoạch (VOIDED - không xóa cứng)
     */
    public function void(string $id, VoidFarmingLogRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE') && !Gate::allows('AGRICULTURE.CREATE') && !Gate::allows('FARMING_LOG.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền hủy bản ghi nhật ký canh tác', status: 403);
        }

        $log = $this->correctionService->voidLog($id, $request->input('void_reason'), auth()->id());

        return ApiResponse::success(
            data: new FarmingLogResource($log),
            message: 'Đã đánh dấu hủy bản ghi nhật ký (VOIDED) và bảo toàn chuỗi kiểm toán'
        );
    }

    /**
     * Lập Bút toán Đính chính bất biến (Amendment) cho nhật ký đã duyệt / sau thu hoạch / đóng băng
     */
    public function amendments(string $id, CreateFarmingLogAmendmentRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.UPDATE') && !Gate::allows('FARMING_LOG.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ cán bộ kỹ thuật / Chủ nhiệm HTX mới có quyền lập Bút toán Đính chính sau thẩm định', status: 403);
        }

        $amendment = $this->correctionService->createAmendment($id, $request->validated(), auth()->id());

        return ApiResponse::success(
            data: new FarmingLogAmendmentResource($amendment),
            message: $amendment->phi_impact_detected
                ? 'Đã ghi nhận Bút toán Đính chính và phát hiện CẢNH BÁO PHI ảnh hưởng lô thu hoạch!'
                : 'Đã ghi nhận Bút toán Đính chính bất biến thành công',
            status: 201
        );
    }

    /**
     * Stream ảnh hiện trường đã ký HMAC (tách chuỗi Base64 khỏi JSON danh sách).
     */
    public function attachmentStream(string $id, Request $request)
    {
        return $this->attachmentService->streamAttachmentFile(
            attachmentId: $id,
            expectedCoopId: $request->query('coop') ? (string) $request->query('coop') : null,
            expectedLogId: $request->query('log') ? (string) $request->query('log') : null
        );
    }
}
