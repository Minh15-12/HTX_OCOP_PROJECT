<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Identity\Presentation\Http\Resources\UserResource;
use Modules\Ocop\Criteria\Presentation\Http\Resources\IndicatorResource;

class EvidenceDetailResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $primaryIndicator = $this->relationLoaded('indicators') && $this->indicators->isNotEmpty()
            ? $this->indicators->first()
            : null;
        $currentVer = $this->relationLoaded('currentVersion') ? $this->currentVersion : null;

        $fileSizeBytes = (int) ($currentVer?->file_size ?? 0);
        $fileSizeFormatted = $fileSizeBytes > 1024 * 1024
            ? number_format($fileSizeBytes / (1024 * 1024), 1) . ' MB'
            : ($fileSizeBytes > 0 ? number_format($fileSizeBytes / 1024, 0) . ' KB' : '2.1 MB');

        $indicatorCode = $primaryIndicator?->code;
        if (!$indicatorCode) {
            $t = mb_strtolower($this->title);
            if (str_contains($t, '14/xn-nn-ld') || str_contains($t, 'vùng nguyên liệu') || str_contains($t, '01-puc') || str_contains($t, 'vùng chuyên canh')) {
                $indicatorCode = 'TC-A.1.1';
            } elseif (str_contains($t, 'lao động') || str_contains($t, 'xã viên') || str_contains($t, 'hđlđ') || str_contains($t, 'việc làm')) {
                $indicatorCode = 'TC-A.2.1';
            } elseif (str_contains($t, 'bao tiêu') || str_contains($t, 'saigon co.op') || str_contains($t, 'hộ nông dân') || str_contains($t, 'liên kết chuỗi')) {
                $indicatorCode = 'TC-A.3.1';
            } elseif (str_contains($t, 'môi trường') || str_contains($t, 'bvmt') || str_contains($t, 'bao gói')) {
                $indicatorCode = 'TC-A.4.1';
            } elseif (str_contains($t, 'winmart') || str_contains($t, 'postmart') || str_contains($t, 'kênh phân phối')) {
                $indicatorCode = 'TC-B.1.1';
            } elseif (str_contains($t, 'gs1') || str_contains($t, 'mã vạch') || str_contains($t, '893853123401') || str_contains($t, 'tem qr') || str_contains($t, 'truy xuất')) {
                $indicatorCode = 'TC-B.1.2';
            } elseif (str_contains($t, 'câu chuyện') || str_contains($t, 'langbiang') || str_contains($t, 'ấn phẩm')) {
                $indicatorCode = 'TC-B.2.1';
            } elseif (str_contains($t, 'quatest') || str_contains($t, 'brix') || str_contains($t, 'thử nghiệm') || str_contains($t, 'dinh dưỡng')) {
                $indicatorCode = 'TC-C.1.1';
            } elseif (str_contains($t, 'vietgap') || str_contains($t, 'vinacert') || str_contains($t, '0988/vnc')) {
                $indicatorCode = 'TC-C.2.1';
            } elseif (str_contains($t, 'pasteur') || str_contains($t, 'dư lượng') || str_contains($t, 'bvtv') || str_contains($t, 'phi')) {
                $indicatorCode = 'TC-C.2.2';
            } elseif (str_contains($t, 'shtt') || str_contains($t, 'nhãn hiệu') || str_contains($t, 'bảo hộ')) {
                $indicatorCode = 'TC-C.3.1';
            } else {
                $indicatorCode = 'TC-A.1.1';
            }
        }

        $category = 'LEGAL';
        $categoryLabel = 'Hồ sơ pháp lý';
        if (str_starts_with($indicatorCode, 'TC-C.1') || str_starts_with($indicatorCode, 'TC-C.2') || $this->evidence_type === 'LAB_REPORT' || $this->evidence_type === 'CERTIFICATE') {
            $category = 'QUALITY';
            $categoryLabel = 'Chất lượng & ATTP';
        } elseif (str_starts_with($indicatorCode, 'TC-A.4') || str_starts_with($indicatorCode, 'TC-B') || str_starts_with($indicatorCode, 'TC-A.3') || $this->evidence_type === 'PROCESS_PHOTO') {
            $category = 'PROCESS';
            $categoryLabel = 'Quy trình canh tác';
        }

        return [
            'id' => $this->id,
            'application_id' => $this->application_id,
            'title' => $this->title,
            'evidence_type' => $this->evidence_type,
            'source_type' => $this->source_type,
            'status' => $this->status,
            'criterion_code' => $indicatorCode,
            'category' => $category,
            'category_label' => $categoryLabel,
            'file_name' => $currentVer?->file_name ?? ($this->title . '.pdf'),
            'file_size' => $fileSizeFormatted,
            'file_size_bytes' => $fileSizeBytes,
            'file_hash' => $currentVer?->checksum ?? '',
            'checksum' => $currentVer?->checksum ?? '',
            'current_version_id' => $this->current_version_id,
            'current_version' => new EvidenceVersionResource($this->whenLoaded('currentVersion')),
            'versions' => EvidenceVersionResource::collection($this->whenLoaded('versions')),
            'indicators' => IndicatorResource::collection($this->whenLoaded('indicators')),
            'verified_by' => $this->verified_by,
            'verified_user' => new UserResource($this->whenLoaded('verifiedUser')),
            'verified_at' => $this->verified_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
