<?php

namespace Modules\Inventory\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Inventory\Application\DTOs\CreateStockIssueDTO;
use Modules\Inventory\Application\DTOs\StockIssueLineDTO;
use Modules\Inventory\Application\Services\StockIssueService;
use Modules\Inventory\Presentation\Http\Requests\CreateStockIssueRequest;
use Modules\Inventory\Presentation\Http\Resources\StockIssueResource;

class StockIssueController extends BaseController
{
    public function __construct(private readonly StockIssueService $issueService) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('INVENTORY.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem phiếu xuất kho', status: 403);
        }

        $filters = $request->only([
            'status',
            'search',
            'crop_season_id',
            'member_id',
            'warehouse_id',
            'is_credit',
            'from_bom',
        ]);
        $perPage = (int) $request->input('per_page', 15);
        $sort = (string) $request->input('sort', '-issue_date');

        $paginator = $this->issueService->listIssues($filters, $perPage, $sort);

        return ApiResponse::success(
            data: StockIssueResource::collection($paginator->items()),
            message: 'Lấy danh sách phiếu xuất kho thành công',
            meta: [
                'page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ]
        );
    }

    public function pendingSummary(): JsonResponse
    {
        if (!Gate::allows('INVENTORY.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem tổng hợp phiếu chờ duyệt', status: 403);
        }

        return ApiResponse::success(
            data: $this->issueService->getPendingSummary(),
            message: 'Lấy thống kê phiếu kho chờ duyệt thành công'
        );
    }

    public function show(string $id): JsonResponse
    {
        if (!Gate::allows('INVENTORY.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem chi tiết phiếu xuất kho', status: 403);
        }

        $issue = $this->issueService->getIssueById($id);

        return ApiResponse::success(
            data: new StockIssueResource($issue),
            message: 'Lấy chi tiết phiếu xuất kho thành công'
        );
    }

    public function store(CreateStockIssueRequest $request): JsonResponse
    {
        if (!Gate::allows('INVENTORY.CREATE') && !Gate::allows('INVENTORY.ISSUE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền lập phiếu xuất kho mới', status: 403);
        }

        $dto = $this->buildDtoFromRequest($request);
        $issue = $this->issueService->createIssue($dto);

        return ApiResponse::success(
            data: new StockIssueResource($issue),
            message: $dto->autoSubmit ? 'Đã lập và gửi duyệt phiếu xuất kho thành công' : 'Khởi tạo phiếu xuất kho thành công',
            status: 201
        );
    }

    public function update(CreateStockIssueRequest $request, string $id): JsonResponse
    {
        if (!Gate::allows('INVENTORY.UPDATE') && !Gate::allows('INVENTORY.ISSUE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền chỉnh sửa phiếu xuất kho', status: 403);
        }

        $dto = $this->buildDtoFromRequest($request);
        $issue = $this->issueService->updateDraftIssue($id, $dto);

        return ApiResponse::success(
            data: new StockIssueResource($issue),
            message: 'Cập nhật phiếu xuất kho nháp thành công'
        );
    }

    public function destroy(string $id): JsonResponse
    {
        if (!Gate::allows('INVENTORY.DELETE') && !Gate::allows('INVENTORY.UPDATE') && !Gate::allows('INVENTORY.ISSUE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xóa phiếu xuất kho nháp', status: 403);
        }

        $this->issueService->deleteDraftIssue($id);

        return ApiResponse::success(
            data: null,
            message: 'Đã xóa phiếu xuất kho nháp thành công'
        );
    }

    public function cancel(string $id): JsonResponse
    {
        if (!Gate::allows('INVENTORY.UPDATE') && !Gate::allows('INVENTORY.ISSUE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền hủy phiếu xuất kho', status: 403);
        }

        $issue = $this->issueService->cancelIssue($id);

        return ApiResponse::success(
            data: new StockIssueResource($issue),
            message: 'Đã hủy phiếu xuất kho thành công'
        );
    }

    public function submit(string $id): JsonResponse
    {
        if (!Gate::allows('INVENTORY.UPDATE') && !Gate::allows('INVENTORY.ISSUE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền gửi duyệt phiếu xuất kho', status: 403);
        }

        $issue = $this->issueService->submitIssue($id);

        return ApiResponse::success(
            data: new StockIssueResource($issue),
            message: 'Gửi duyệt phiếu xuất kho thành công'
        );
    }

    public function approve(string $id): JsonResponse
    {
        if (!Gate::allows('STOCK.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền phê duyệt phiếu xuất kho (yêu cầu quyền STOCK.APPROVE)', status: 403);
        }

        $issue = $this->issueService->approveIssue($id);

        return ApiResponse::success(
            data: new StockIssueResource($issue),
            message: 'Phê duyệt phiếu xuất kho và trừ tồn khả dụng thành công'
        );
    }

    public function printVoucher02(string $id): JsonResponse
    {
        if (!Gate::allows('INVENTORY.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem chứng từ phiếu xuất kho', status: 403);
        }

        $voucherData = $this->issueService->getVoucher02Data($id);

        return ApiResponse::success(
            data: $voucherData,
            message: 'Tải dữ liệu Phiếu xuất kho Mẫu 02-VT thành công'
        );
    }

    public function returnPackaging(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('INVENTORY.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền ghi nhận thu hồi vỏ bao bì', status: 403);
        }

        $request->validate([
            'returned_count' => 'required|integer|min:1',
            'proof_photo_url' => 'nullable|string|max:1000',
        ]);

        $issue = $this->issueService->recordPackagingReturn(
            $id,
            (int) $request->input('returned_count'),
            $request->input('proof_photo_url')
        );

        return ApiResponse::success(
            data: new StockIssueResource($issue),
            message: 'Ghi nhận thu hồi vỏ bao bì thuốc BVTV thành công'
        );
    }

    private function buildDtoFromRequest(CreateStockIssueRequest $request): CreateStockIssueDTO
    {
        $lineDtos = [];
        foreach ($request->input('lines') as $line) {
            $lineDtos[] = new StockIssueLineDTO(
                materialId: $line['material_id'],
                quantity: (float) $line['quantity'],
                unitPrice: isset($line['unit_price']) ? (float) $line['unit_price'] : 0.0,
                batchCode: $line['batch_code'] ?? null
            );
        }

        $rawIssueType = $request->input('issue_type');
        $isCredit = $rawIssueType === 'CREDIT_ADVANCE' || (bool) $request->input('is_credit', false);
        $issueType = $rawIssueType ?: ($isCredit ? 'CREDIT_ADVANCE' : 'SALE_CASH');
        $fundChannel = $issueType === 'SALE_BANK'
            ? 'BANK_112'
            : (string) $request->input('fund_channel', 'CASH_111');

        return new CreateStockIssueDTO(
            issueDate: $request->input('issue_date'),
            lines: $lineDtos,
            memberId: $request->input('member_id'),
            cropSeasonId: $request->input('crop_season_id'),
            purpose: $request->input('purpose'),
            customIssueNumber: $request->input('custom_issue_number'),
            cooperativeId: $request->input('cooperative_id'),
            isCredit: $issueType === 'CREDIT_ADVANCE',
            warehouseId: $request->input('warehouse_id'),
            issueType: $issueType,
            fundChannel: $fundChannel,
            autoSubmit: $request->boolean('auto_submit', false)
        );
    }
}
