<?php

namespace Modules\Ocop\Evidence\Presentation\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Identity\Presentation\Http\Resources\UserResource;
use Modules\Ocop\Criteria\Presentation\Http\Resources\IndicatorResource;

class EvidenceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $primaryIndicator = $this->relationLoaded('indicators') && $this->indicators->isNotEmpty()
            ? $this->indicators->first()
            : null;
        $currentVer = $this->relationLoaded('currentVersion') ? $this->currentVersion : null;

        $fileSizeBytes = (int) ($currentVer?->file_size ?? 0);
        $fileSizeFormatted = $fileSizeBytes > 1024 * 1024
            ? number_format($fileSizeBytes / (1024 * 1024), 1).' MB'
            : ($fileSizeBytes > 0 ? number_format($fileSizeBytes / 1024, 0).' KB' : '0 KB');

        $indicatorCode = $primaryIndicator?->code;
        $semanticTag = $this->semantic_tag;

        // Phân loại theo evidence_type / semantic_tag; không suy đoán cứng mã TC-* theo từ khóa tiêu đề.
        $qualityTypes = ['LAB_REPORT', 'CERTIFICATE', 'MC_05_LAB_TEST', 'TEST_RESULT_CERTIFICATE', 'VIETGAP_CERTIFICATE'];
        $qualityTags = ['LAB_TEST_RESULT', 'QUALITY_CERTIFICATE', 'TEST_RESULT_CERTIFICATE', 'VIETGAP_CERTIFICATE'];
        $processTypes = ['PROCESS_PHOTO', 'MC_08_ENVIRONMENT', 'MC_06_BARCODE_QR', 'ENVIRONMENTAL_COMMITMENT', 'PACKAGING_AND_QR_LABEL', 'PHI_LOG'];
        $processTags = ['PROCESS_RECORD', 'ENVIRONMENTAL_COMMITMENT', 'PACKAGING_AND_QR_LABEL', 'PHI_LOG', 'SUPPLY_CONTRACT', 'FARM_PLOT_OR_LAND_USE'];

        $category = 'LEGAL';
        $categoryLabel = 'Hồ sơ pháp lý';
        if (in_array($this->evidence_type, $qualityTypes, true) || in_array($semanticTag, $qualityTags, true)) {
            $category = 'QUALITY';
            $categoryLabel = 'Chất lượng & ATTP';
        } elseif (in_array($this->evidence_type, $processTypes, true) || in_array($semanticTag, $processTags, true)) {
            $category = 'PROCESS';
            $categoryLabel = 'Quy trình canh tác & chuỗi cung ứng';
        } elseif (in_array($semanticTag, ['IP_TRADEMARK_CERTIFICATE', 'IP_CERTIFICATE'], true)) {
            $category = 'LEGAL';
            $categoryLabel = 'Sở hữu trí tuệ & pháp lý';
        }

        $today = now()->toDateString();
        $validToStr = $this->valid_to?->format('Y-m-d');
        $expiryStatus = 'NO_EXPIRY';
        if ($validToStr) {
            if ($validToStr < $today) {
                $expiryStatus = 'EXPIRED';
            } elseif ($validToStr <= now()->addDays(30)->toDateString()) {
                $expiryStatus = 'EXPIRING_SOON';
            } else {
                $expiryStatus = 'VALID';
            }
        }

        return [
            'id' => $this->id,
            'cooperative_id' => $this->cooperative_id,
            'application_id' => $this->application_id,
            'source_evidence_id' => $this->source_evidence_id,
            'is_shared_vault' => $this->application_id === null,
            'application' => $this->whenLoaded('application', function () {
                return $this->application ? [
                    'id' => $this->application->id,
                    'application_number' => $this->application->application_number,
                    'status' => $this->application->status,
                ] : null;
            }),
            'title' => $this->title,
            'evidence_type' => $this->evidence_type,
            'semantic_tag' => $semanticTag,
            'source_type' => $this->source_type,
            'status' => $this->status,
            'rejection_reason' => $this->rejection_reason,
            'valid_from' => $this->valid_from?->format('Y-m-d'),
            'valid_to' => $validToStr,
            'expiry_status' => $expiryStatus,
            'criterion_code' => $indicatorCode,
            'category' => $category,
            'category_label' => $categoryLabel,
            'file_name' => $currentVer?->file_name ?? ($this->title.'.pdf'),
            'file_size' => $fileSizeFormatted,
            'file_size_bytes' => $fileSizeBytes,
            'file_hash' => $currentVer?->checksum ?? '',
            'checksum' => $currentVer?->checksum ?? '',
            'current_version_id' => $this->current_version_id,
            'current_version' => new EvidenceVersionResource($this->whenLoaded('currentVersion')),
            'versions_count' => $this->relationLoaded('versions') ? $this->versions->count() : ($currentVer?->version_number ?? 1),
            'versions' => EvidenceVersionResource::collection($this->whenLoaded('versions')),
            'indicators' => IndicatorResource::collection($this->whenLoaded('indicators')),
            'uploaded_by' => $this->uploaded_by,
            'verified_by' => $this->verified_by,
            'verified_user' => new UserResource($this->whenLoaded('verifiedUser')),
            'verified_at' => $this->verified_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
