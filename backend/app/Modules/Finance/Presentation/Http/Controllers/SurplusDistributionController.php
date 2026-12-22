<?php

namespace Modules\Finance\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Modules\Finance\Application\DTOs\CreateSurplusDistributionPlanDTO;
use Modules\Finance\Application\Services\SurplusDistributionService;
use Modules\Finance\Application\Services\SurplusReconciliationService;
use Modules\Finance\Presentation\Http\Requests\CreateSurplusDistributionPlanRequest;
use Modules\Finance\Presentation\Http\Resources\SurplusDistributionPlanResource;

class SurplusDistributionController extends BaseController
{
    public function __construct(
        private readonly SurplusDistributionService $surplusService,
        private readonly SurplusReconciliationService $reconciliationService
    ) {}

    public function preview(Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem đối chiếu thặng dư', status: 403);
        }

        $financialYear = (int) $request->input('financial_year', date('Y'));
        if ($financialYear < 2000 || $financialYear > 2100) {
            return ApiResponse::error('VALIDATION_FAILED', 'Niên độ kế toán không hợp lệ', status: 422);
        }

        $preview = $this->reconciliationService->buildPreview(
            financialYear: $financialYear,
            cooperativeId: $request->input('cooperative_id')
        );

        return ApiResponse::success(
            data: $preview,
            message: 'Tổng hợp và đối chiếu thặng dư niên độ thành công'
        );
    }

    public function myAllocations(): JsonResponse
    {
        $items = $this->surplusService->listMyAllocations();

        return ApiResponse::success(
            data: $items,
            message: 'Lấy lịch sử phân phối thặng dư cá nhân thành công'
        );
    }

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem phương án phân phối thặng dư', status: 403);
        }

        $filters = $request->only(['financial_year', 'status', 'search']);
        $perPage = (int) $request->input('per_page', 15);
        $sort = (string) $request->input('sort', '-financial_year');

        $paginator = $this->surplusService->listPlans($filters, $perPage, $sort);

        return ApiResponse::success(
            data: SurplusDistributionPlanResource::collection($paginator->items()),
            message: 'Lấy danh sách phương án phân phối thặng dư thành công',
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
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem chi tiết phương án phân phối thặng dư', status: 403);
        }

        $plan = $this->surplusService->getPlanById($id);

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Lấy chi tiết phương án phân phối thặng dư thành công'
        );
    }

    public function store(CreateSurplusDistributionPlanRequest $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền lập phương án phân phối thặng dư mới', status: 403);
        }

        $plan = $this->surplusService->createPlan($this->buildPlanDto($request));

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Khởi tạo phương án phân phối thặng dư thành công',
            status: 201
        );
    }

    public function update(string $id, CreateSurplusDistributionPlanRequest $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền cập nhật phương án phân phối thặng dư', status: 403);
        }

        $plan = $this->surplusService->updatePlan($id, $this->buildPlanDto($request));

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Cập nhật và tính lại phương án phân phối thặng dư thành công'
        );
    }

    public function recalculate(string $id): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền tính lại phương án phân phối thặng dư', status: 403);
        }

        $plan = $this->surplusService->recalculatePlan($id);

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Đã đồng bộ lại dữ liệu sổ sách và tính lại bảng phân bổ thặng dư'
        );
    }

    public function submit(string $id): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền gửi duyệt phương án phân phối thặng dư', status: 403);
        }

        $plan = $this->surplusService->submitPlan($id);

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Gửi duyệt phương án phân phối thặng dư thành công'
        );
    }

    public function approve(string $id): JsonResponse
    {
        if (!Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền phê duyệt phương án phân phối thặng dư', status: 403);
        }

        $plan = $this->surplusService->approvePlan($id);

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Phê duyệt phương án phân phối thặng dư thành công'
        );
    }

    public function reject(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền từ chối phương án phân phối thặng dư', status: 403);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ], [
            'reason.required' => 'Vui lòng nhập lý do từ chối phương án',
            'reason.min' => 'Lý do từ chối phải có ít nhất 5 ký tự',
        ]);

        $plan = $this->surplusService->rejectPlan($id, $validated['reason']);

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Đã từ chối phương án phân phối thặng dư và trả về cho Kế toán điều chỉnh'
        );
    }

    public function cancel(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền hủy phương án phân phối thặng dư', status: 403);
        }

        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:5', 'max:500'],
        ], [
            'reason.required' => 'Vui lòng nhập lý do hủy phương án',
            'reason.min' => 'Lý do hủy phải có ít nhất 5 ký tự',
        ]);

        $plan = $this->surplusService->cancelPlan($id, $validated['reason']);

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Đã hủy phương án phân phối thặng dư. Bạn có thể lập phương án mới cho niên độ này.'
        );
    }

    public function execute(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thực thi chi trả hoặc tái đầu tư thặng dư', status: 403);
        }

        $request->validate([
            'reinvest_as_capital' => ['nullable', 'boolean'],
            'reinvest_member_ids' => ['nullable', 'array'],
            'reinvest_member_ids.*' => ['uuid'],
            'fund_channel' => ['nullable', 'string', 'in:CASH_111,BANK_112'],
            'auto_deduct_overdue_debt' => ['nullable', 'boolean'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $options = [
            'reinvest_as_capital' => (bool) $request->input('reinvest_as_capital', false),
            'reinvest_member_ids' => $request->input('reinvest_member_ids'),
            'fund_channel' => $request->input('fund_channel', 'CASH_111'),
            'notes' => $request->input('notes'),
        ];
        if ($request->has('auto_deduct_overdue_debt')) {
            $options['auto_deduct_overdue_debt'] = (bool) $request->boolean('auto_deduct_overdue_debt');
        }

        $plan = $this->surplusService->executePlan($id, $options);

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: $options['reinvest_as_capital']
                ? 'Thực thi phương án thành công: Đã chuyển thặng dư thành vốn góp tái đầu tư cho xã viên'
                : 'Thực thi phương án thành công: Đã tạo phiếu chi trả thặng dư và ghi sổ kế toán'
        );
    }

    public function uploadResolutionDocument(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('FINANCE.UPDATE') && !Gate::allows('FINANCE.TRANSACTION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền đính kèm Nghị quyết Đại hội thành viên', status: 403);
        }

        $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:10240'],
            'resolution_number' => ['nullable', 'string', 'max:120'],
            'resolution_date' => ['nullable', 'date'],
        ], [
            'file.required' => 'Vui lòng chọn tệp Nghị quyết Đại hội thành viên',
            'file.mimes' => 'Tệp Nghị quyết chỉ chấp nhận định dạng PDF, JPG, PNG hoặc WEBP',
            'file.max' => 'Dung lượng tệp tối đa 10MB',
        ]);

        $plan = $this->surplusService->uploadResolutionDocument(
            id: $id,
            file: $request->file('file'),
            resolutionNumber: $request->input('resolution_number'),
            resolutionDate: $request->input('resolution_date')
        );

        return ApiResponse::success(
            data: new SurplusDistributionPlanResource($plan),
            message: 'Đã đính kèm tệp Nghị quyết Đại hội thành viên thành công'
        );
    }

    public function downloadResolutionDocument(string $id): Response|JsonResponse
    {
        if (!Gate::allows('FINANCE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền tải tệp Nghị quyết Đại hội thành viên', status: 403);
        }

        $doc = $this->surplusService->downloadResolutionDocument($id);

        $safeFilename = str_replace(['"', "\r", "\n"], '', basename((string) $doc['filename']));

        return response($doc['content'], 200, [
            'Content-Type' => $doc['mime'],
            'Content-Disposition' => 'inline; filename="'.$safeFilename.'"',
            'X-Content-Type-Options' => 'nosniff',
            'Content-Security-Policy' => "sandbox; default-src 'none'",
        ]);
    }

    private function buildPlanDto(CreateSurplusDistributionPlanRequest $request): CreateSurplusDistributionPlanDTO
    {
        $defaultServiceWeight = (float) config('htx.legal.min_surplus_service_usage_weight', 51.0);
        $defaultCapitalWeight = round(100.0 - $defaultServiceWeight, 2);

        return new CreateSurplusDistributionPlanDTO(
            financialYear: (int) $request->input('financial_year'),
            totalSurplus: (float) $request->input('total_surplus'),
            distributableSurplus: (float) $request->input('distributable_surplus'),
            capitalWeight: $request->filled('capital_weight') ? (float) $request->input('capital_weight') : $defaultCapitalWeight,
            serviceUsageWeight: $request->filled('service_usage_weight') ? (float) $request->input('service_usage_weight') : $defaultServiceWeight,
            customPlanCode: $request->input('custom_plan_code'),
            cooperativeId: $request->input('cooperative_id'),
            isManualOverride: (bool) $request->boolean('is_manual_override', false),
            adjustmentReason: $request->input('adjustment_reason'),
            reserveFundRate: $request->has('reserve_fund_rate') ? (float) $request->input('reserve_fund_rate') : null,
            developmentFundRate: (float) $request->input('development_fund_rate', 0.0),
            welfareFundRate: (float) $request->input('welfare_fund_rate', 0.0),
            internalServiceSurplus: $request->has('internal_service_surplus') ? (float) $request->input('internal_service_surplus') : null,
            externalServiceSurplus: $request->has('external_service_surplus') ? (float) $request->input('external_service_surplus') : null,
            corporateTaxAmount: (float) $request->input('corporate_tax_amount', 0.0),
            accountingBasis: (string) $request->input('accounting_basis', 'CASH_FLOW'),
            autoDeductOverdueDebt: (bool) $request->boolean('auto_deduct_overdue_debt', false),
            resolutionNumber: $request->input('resolution_number'),
            resolutionDate: $request->input('resolution_date')
        );
    }
}
