<?php

namespace Modules\Ocop\Evaluation\Presentation\Http\Controllers;

use App\Shared\Application\Responses\ApiResponse;
use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Evaluation\Application\DTOs\SaveEvaluatorScoreDTO;
use Modules\Ocop\Evaluation\Application\Services\EvaluatorScoreService;
use Modules\Ocop\Evaluation\Presentation\Http\Requests\SaveEvaluatorScoreRequest;
use Modules\Ocop\Evaluation\Presentation\Http\Resources\EvaluatorAssignmentResource;
use Modules\Ocop\Evaluation\Presentation\Http\Resources\EvaluatorScoreResource;

class EvaluatorScoreController extends BaseController
{
    public function __construct(
        private readonly EvaluatorScoreService $scoreService
    ) {}

    public function index(string $sessionId, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_EVALUATION.READ') && !Gate::allows('OCOP_EVALUATION.SCORE') && !Gate::allows('OCOP_EVALUATION.CONSOLIDATE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền xem phiếu chấm điểm đánh giá OCOP', status: 403);
        }

        $user = auth()->user();
        $userId = (string) ($user?->id ?? '');
        $isChairmanOrAdmin = $user !== null && (
            $user->hasRole('COUNCIL_CHAIR')
            || $user->hasRole('CHAIRMAN')
            || $user->hasRole('ADMIN')
            || $user->hasRole('SYSTEM_ADMIN')
            || $user->hasRole('AUTHORITY')
        );

        $assignments = $this->scoreService->getScoresBySession($sessionId, $userId, $isChairmanOrAdmin);

        return $this->success(
            data: EvaluatorAssignmentResource::collection($assignments),
            message: 'Tải danh sách phiếu chấm điểm thành công'
        );
    }

    public function store(string $sessionId, SaveEvaluatorScoreRequest $request): JsonResponse
    {
        if (!Gate::allows('OCOP_EVALUATION.SCORE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền chấm điểm đánh giá OCOP', status: 403);
        }

        $evaluatorId = auth()->id() ?: (string) $request->input('evaluator_id', '');
        $dto = SaveEvaluatorScoreDTO::fromArray($request->validated());

        $scores = $this->scoreService->saveScores($sessionId, $evaluatorId, $dto);

        return $this->success(
            data: EvaluatorScoreResource::collection($scores),
            message: 'Lưu điểm đánh giá thành công',
            status: 200
        );
    }

    public function lock(string $id, Request $request): JsonResponse
    {
        if (!Gate::allows('OCOP_EVALUATION.LOCK') && !Gate::allows('OCOP_EVALUATION.SCORE')) {
            return ApiResponse::error('FORBIDDEN', 'Bạn không có quyền khóa phiếu chấm điểm', status: 403);
        }

        $evaluatorId = auth()->id() ?: (string) $request->input('evaluator_id', '');

        $assignment = $this->scoreService->lockScores($id, $evaluatorId);

        return $this->success(
            data: new EvaluatorAssignmentResource($assignment),
            message: 'Khóa phiếu chấm điểm thành công'
        );
    }
}
