<?php

namespace Modules\Ocop\Evaluation\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Evaluation\Application\DTOs\ApproveFinalDecisionDTO;
use Modules\Ocop\Evaluation\Application\DTOs\RejectApplicationDTO;
use Modules\Ocop\Evaluation\Application\Services\FinalDecisionService;
use Modules\Ocop\Evaluation\Presentation\Http\Requests\ApproveFinalDecisionRequest;
use Modules\Ocop\Evaluation\Presentation\Http\Requests\RejectApplicationRequest;
use Modules\Ocop\Evaluation\Presentation\Http\Resources\FinalDecisionResource;

class FinalDecisionController extends BaseController
{
    public function __construct(
        private readonly FinalDecisionService $decisionService
    ) {}

    public function index(Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_DECISION.READ') && !Gate::allows('OCOP_APPLICATION.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem danh sách quyết định OCOP', status: 403);
        }

        $decisions = $this->decisionService->listDecisions($request->all());

        return $this->success(
            data: FinalDecisionResource::collection($decisions),
            message: 'Tải danh sách quyết định công nhận OCOP thành công'
        );
    }

    public function show(string $applicationId): JsonResponse
    {
        if (!Gate::allows('OCOP_DECISION.READ') && !Gate::allows('OCOP_APPLICATION.READ')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem quyết định công nhận OCOP', status: 403);
        }

        $decision = $this->decisionService->getDecision($applicationId);

        return $this->success(
            data: new FinalDecisionResource($decision),
            message: 'Tải thông tin quyết định công nhận OCOP thành công'
        );
    }

    public function approve(string $applicationId, ApproveFinalDecisionRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_DECISION.APPROVE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền phê duyệt quyết định OCOP', status: 403);
        }

        $dto = ApproveFinalDecisionDTO::fromArray($request->validated());
        $decision = $this->decisionService->approve($applicationId, $dto);

        return $this->success(
            data: new FinalDecisionResource($decision),
            message: 'Phê duyệt kết quả công nhận OCOP chính thức thành công',
            status: 201
        );
    }

    public function reject(string $applicationId, RejectApplicationRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_DECISION.APPROVE') && !Gate::allows('OCOP_APPLICATION.RETURN')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền từ chối quyết định công nhận OCOP', status: 403);
        }

        $dto = RejectApplicationDTO::fromArray($request->validated());
        $decision = $this->decisionService->reject($applicationId, $dto);

        return $this->success(
            data: new FinalDecisionResource($decision),
            message: 'Từ chối công nhận hồ sơ OCOP thành công',
            status: 201
        );
    }
}
