<?php

namespace Modules\Agriculture\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Agriculture\Application\DTOs\CreateLotDTO;
use Modules\Agriculture\Application\Services\LotService;
use Modules\Agriculture\Presentation\Http\Requests\CreateLotRequest;
use Modules\Agriculture\Presentation\Http\Resources\LotResource;

class LotController extends BaseController
{
    public function __construct(private readonly LotService $lotService) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem danh sách lô sản phẩm', status: 403);
        }

        $filters = $request->only(['search', 'status']);
        $perPage = (int) $request->input('per_page', 15);
        $sort = (string) $request->input('sort', '-created_at');

        $paginator = $this->lotService->listLots($filters, $perPage, $sort);

        return ApiResponse::success(
            data: LotResource::collection($paginator->items()),
            message: 'Lấy danh sách lô sản phẩm thành công',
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
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem thông tin lô sản phẩm', status: 403);
        }

        $lot = $this->lotService->getLotById($id);

        return ApiResponse::success(
            data: new LotResource($lot),
            message: 'Lấy thông tin lô sản phẩm thành công'
        );
    }

    public function traceability(string $id): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền truy xuất nguồn gốc lô sản phẩm', status: 403);
        }

        $tree = $this->lotService->getLotTraceability($id);

        return ApiResponse::success(
            data: $tree,
            message: 'Truy xuất nguồn gốc lô sản phẩm thành công'
        );
    }

    public function store(CreateLotRequest $request): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.CREATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền khởi tạo lô sản phẩm', status: 403);
        }

        $dto = new CreateLotDTO(
            harvestId: $request->input('harvest_id'),
            quantity: $request->has('quantity') ? (float) $request->input('quantity') : null,
            unit: $request->input('unit'),
            customLotCode: $request->input('custom_lot_code'),
            sourceInformation: $request->input('source_information')
        );

        $lot = $this->lotService->createLot($dto);

        return ApiResponse::success(
            data: new LotResource($lot),
            message: 'Khởi tạo lô sản phẩm thành công',
            status: 201
        );
    }

    public function recall(Request $request, string $id): JsonResponse
    {
        $user = $request->user();
        $isOwnerOrAgri = $user?->hasRole('HTX_OWNER') || $user?->hasRole('AGRICULTURE_OFFICER') || $user?->hasRole('SYSTEM_ADMIN');
        if (!$isOwnerOrAgri) {
            return ApiResponse::error('FORBIDDEN', 'Chỉ Chủ tịch HTX (HTX_OWNER) và Cán bộ Nông nghiệp mới có thẩm quyền kích hoạt lệnh thu hồi lô sản phẩm (VietGAP Mục 4.10)', status: 403);
        }

        $request->validate([
            'reason' => 'required|string|min:5|max:1000',
        ]);

        $lot = $this->lotService->recallLot($id, $request->input('reason'), (string) ($user?->id ?? 'system'));

        return ApiResponse::success(
            data: new LotResource($lot),
            message: "Đã kích hoạt lệnh thu hồi khẩn cấp lô sản phẩm [{$lot->lot_code}] thành công"
        );
    }

    public function split(Request $request, string $id): JsonResponse
    {
        if (!Gate::allows('AGRICULTURE.CREATE') && !Gate::allows('AGRICULTURE.UPDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền thực hiện chia tách lô sản phẩm', status: 403);
        }

        $request->validate([
            'split_items' => 'required|array|min:1',
            'split_items.*.quantity' => 'required|numeric|min:0.01',
            'split_items.*.packaging_type' => 'nullable|string',
            'tare_loss_kg' => 'nullable|numeric|min:0',
        ]);

        $splitItems = $request->input('split_items');
        $tareLossKg = (float) $request->input('tare_loss_kg', 0);

        $childLots = $this->lotService->splitLot($id, $splitItems, $tareLossKg, (string) ($request->user()?->id ?? 'system'));

        return ApiResponse::success(
            data: LotResource::collection($childLots),
            message: 'Chia tách lô thành phẩm thương phẩm đóng gói thành công',
            status: 201
        );
    }
}
