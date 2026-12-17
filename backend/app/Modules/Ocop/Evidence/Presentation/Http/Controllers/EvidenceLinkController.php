<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Controllers;

use App\Shared\Presentation\Http\Controllers\BaseController;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Gate;
use Modules\Ocop\Evidence\Application\DTOs\LinkEvidenceDTO;
use Modules\Ocop\Evidence\Application\Services\EvidenceLinkService;
use Modules\Ocop\Evidence\Presentation\Http\Requests\LinkEvidenceRequest;

class EvidenceLinkController extends BaseController
{
    public function __construct(
        private readonly EvidenceLinkService $linkService
    ) {}

    public function linkToIndicator(string $id, LinkEvidenceRequest $request): JsonResponse
    {
        if (
            !Gate::allows('OCOP_EVIDENCE.UPLOAD')
            && !Gate::allows('OCOP_APPLICATION.UPDATE')
            && !Gate::allows('OCOP.UPDATE')
        ) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền gán minh chứng vào chỉ tiêu OCOP', 403);
        }

        $payload = array_merge($request->validated(), ['evidence_id' => $id]);
        $dto = LinkEvidenceDTO::fromArray($payload);
        $link = $this->linkService->linkToIndicator($dto);

        return $this->success(
            data: $link,
            message: 'Gán minh chứng vào chỉ tiêu thành công',
            status: 201
        );
    }

    public function unlinkFromIndicator(string $id, string $indicatorId): JsonResponse
    {
        if (
            !Gate::allows('OCOP_EVIDENCE.UPLOAD')
            && !Gate::allows('OCOP_APPLICATION.UPDATE')
            && !Gate::allows('OCOP.UPDATE')
        ) {
            return $this->error('FORBIDDEN', 'Bạn không có quyền gỡ minh chứng khỏi chỉ tiêu OCOP', 403);
        }

        $this->linkService->unlinkFromIndicator($id, $indicatorId);

        return $this->success(
            data: null,
            message: 'Gỡ gán minh chứng khỏi chỉ tiêu thành công'
        );
    }
}
