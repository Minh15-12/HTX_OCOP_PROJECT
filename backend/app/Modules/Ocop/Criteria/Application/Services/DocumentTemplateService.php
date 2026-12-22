<?php

namespace Modules\Ocop\Criteria\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use App\Shared\Infrastructure\Security\UploadedFileSecurityValidator;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\DocumentTemplateModel;
use PhpOffice\PhpWord\TemplateProcessor;

class DocumentTemplateService
{
    public const VALID_FORM_TYPES = ['FORM_01', 'FORM_02', 'FORM_03', 'FULL_DOSSIER'];

    public const MAX_BYTES = 10 * 1024 * 1024;

    private readonly UploadedFileSecurityValidator $fileSecurityValidator;

    public function __construct(
        private readonly MalwareScanGuard $malwareGuard,
        private readonly AuditService $auditService,
        ?UploadedFileSecurityValidator $fileSecurityValidator = null
    ) {
        $this->fileSecurityValidator = $fileSecurityValidator ?? new UploadedFileSecurityValidator;
    }

    /**
     * Danh sách biến giữ chỗ ${...} tiêu chuẩn hệ thống tự điền vào mẫu Word (.docx).
     *
     * @return array<int, array{key: string, description: string, scope: string}>
     */
    public static function supportedPlaceholders(): array
    {
        return [
            ['key' => 'coop_name', 'description' => 'Tên pháp lý Hợp tác xã / Chủ thể OCOP', 'scope' => 'scalar'],
            ['key' => 'tax_code', 'description' => 'Mã số thuế / Mã đăng ký HTX', 'scope' => 'scalar'],
            ['key' => 'address', 'description' => 'Địa chỉ trụ sở HTX', 'scope' => 'scalar'],
            ['key' => 'rep_name', 'description' => 'Người đại diện theo pháp luật', 'scope' => 'scalar'],
            ['key' => 'rep_title', 'description' => 'Chức danh người đại diện', 'scope' => 'scalar'],
            ['key' => 'product_name', 'description' => 'Tên sản phẩm đăng ký OCOP', 'scope' => 'scalar'],
            ['key' => 'application_number', 'description' => 'Mã số hồ sơ OCOP', 'scope' => 'scalar'],
            ['key' => 'version_code', 'description' => 'Mã phiên bản bộ tiêu chí áp dụng', 'scope' => 'scalar'],
            ['key' => 'legal_basis', 'description' => 'Văn bản căn cứ pháp lý của phiên bản', 'scope' => 'scalar'],
            ['key' => 'submission_authority', 'description' => 'Cơ quan tiếp nhận thẩm định', 'scope' => 'scalar'],
            ['key' => 'target_star', 'description' => 'Hạng sao mục tiêu (3/4/5)', 'scope' => 'scalar'],
            ['key' => 'total_score', 'description' => 'Tổng điểm tự đánh giá', 'scope' => 'scalar'],
            ['key' => 'export_date', 'description' => 'Ngày xuất chứng từ (DD/MM/YYYY)', 'scope' => 'scalar'],
            ['key' => 'indicator_code', 'description' => 'Cột lặp bảng: Mã chỉ tiêu', 'scope' => 'table_indicator'],
            ['key' => 'indicator_name', 'description' => 'Cột lặp bảng: Tên chỉ tiêu', 'scope' => 'table_indicator'],
            ['key' => 'indicator_max', 'description' => 'Cột lặp bảng: Điểm tối đa', 'scope' => 'table_indicator'],
            ['key' => 'self_score', 'description' => 'Cột lặp bảng: Điểm tự chấm', 'scope' => 'table_indicator'],
            ['key' => 'explanation', 'description' => 'Cột lặp bảng: Thuyết minh căn cứ', 'scope' => 'table_indicator'],
            ['key' => 'ev_stt', 'description' => 'Cột lặp bảng minh chứng: STT', 'scope' => 'table_evidence'],
            ['key' => 'ev_code', 'description' => 'Cột lặp bảng minh chứng: Mã đầu mục', 'scope' => 'table_evidence'],
            ['key' => 'ev_label', 'description' => 'Cột lặp bảng minh chứng: Tên đầu mục', 'scope' => 'table_evidence'],
            ['key' => 'ev_file', 'description' => 'Cột lặp bảng minh chứng: Tệp & Trạng thái', 'scope' => 'table_evidence'],
            ['key' => 'ev_sha256', 'description' => 'Cột lặp bảng minh chứng: Mã băm SHA-256', 'scope' => 'table_evidence'],
            ['key' => 'extra.<key>', 'description' => 'Trường kê khai mở rộng từ extra_fields', 'scope' => 'extra'],
        ];
    }

    public function listByVersion(string $versionId): Collection
    {
        $this->assertVersionExists($versionId);

        return DocumentTemplateModel::where('criteria_version_id', $versionId)
            ->orderByRaw("CASE WHEN status = 'ACTIVE' THEN 0 ELSE 1 END")
            ->orderByDesc('created_at')
            ->get();
    }

    public function uploadTemplate(
        string $versionId,
        UploadedFile $file,
        string $formType,
        string $name,
        ?string $templateVersion = null,
        ?string $actorId = null
    ): DocumentTemplateModel {
        $version = $this->assertVersionExists($versionId);
        $formType = strtoupper(trim($formType));
        if (!in_array($formType, self::VALID_FORM_TYPES, true)) {
            throw new DomainException(
                "Loại biểu mẫu [{$formType}] không hợp lệ. Chỉ chấp nhận: ".implode(', ', self::VALID_FORM_TYPES),
                'INVALID_TEMPLATE_FORM_TYPE',
                null,
                422
            );
        }

        if (strtolower((string) $file->getClientOriginalExtension()) !== 'docx') {
            throw new DomainException('Mẫu biểu kết xuất phải có định dạng Word (.docx)', 'INVALID_TEMPLATE_FILE', null, 422);
        }

        // Quét bảo mật OWASP ASVS V12 (chặn XXE/DTD, VBA Macro, Zip Slip, Zip Bomb) & MalwareScanGuard (fail-closed)
        $validated = $this->fileSecurityValidator->validateEvidenceFile($file, self::MAX_BYTES);
        if ($validated['mime_type'] !== UploadedFileSecurityValidator::DOCX_MIME) {
            throw new DomainException('Nội dung tệp không phải tài liệu Word (.docx) hợp lệ', 'INVALID_TEMPLATE_FILE', null, 422);
        }
        $this->malwareGuard->assertUploadedFileClean($file, null, 'OCOP_DOCUMENT_TEMPLATE');

        $realPath = (string) $file->getRealPath();
        try {
            $processor = new TemplateProcessor($realPath);
            $detectedVariables = array_values(array_unique($processor->getVariables()));
        } catch (\Throwable $e) {
            Log::warning('Failed to inspect OCOP DOCX template variables', [
                'exception' => get_class($e),
                'message' => $e->getMessage(),
            ]);
            throw new DomainException('Không đọc được cấu trúc tệp mẫu Word (.docx)', 'INVALID_TEMPLATE_FILE', null, 422);
        }

        $checksum = hash_file('sha256', $realPath) ?: '';
        $templateId = (string) Str::uuid();
        $tplVersionCode = trim((string) $templateVersion) !== ''
            ? trim((string) $templateVersion)
            : sprintf('%s-%s-V%s', $version->version_code, $formType, now()->format('YmdHis'));

        $disk = (string) config('filesystems.evidence_disk', 'local');
        $dir = "document-templates/{$version->id}/{$formType}";
        $storedName = "{$templateId}.docx";
        $storedPath = "{$dir}/{$storedName}";
        try {
            Storage::disk($disk)->putFileAs($dir, $file, $storedName);
        } catch (\Throwable $storageError) {
            if ($disk === 'local') {
                throw $storageError;
            }
            Log::warning('Primary storage disk unavailable for OCOP document template, falling back to local disk', [
                'disk' => $disk,
                'error' => $storageError->getMessage(),
            ]);
            $disk = 'local';
            Storage::disk('local')->putFileAs($dir, $file, $storedName);
        }

        try {
            $template = DB::transaction(function () use (
                $templateId,
                $version,
                $formType,
                $tplVersionCode,
                $name,
                $disk,
                $storedPath,
                $validated,
                $checksum,
                $detectedVariables,
                $actorId
            ) {
                DocumentTemplateModel::where('criteria_version_id', $version->id)
                    ->where('form_type', $formType)
                    ->where('status', 'ACTIVE')
                    ->update(['status' => 'ARCHIVED']);

                return DocumentTemplateModel::create([
                    'id' => $templateId,
                    'criteria_version_id' => $version->id,
                    'form_type' => $formType,
                    'template_version' => mb_substr($tplVersionCode, 0, 80),
                    'name' => mb_substr(trim($name), 0, 255),
                    'file_disk' => $disk,
                    'file_reference' => $storedPath,
                    'original_filename' => $validated['safe_original_name'],
                    'checksum_sha256' => $checksum,
                    'placeholder_schema' => [
                        'detected_variables' => $detectedVariables,
                    ],
                    'status' => 'ACTIVE',
                    'uploaded_by' => $actorId,
                ]);
            });
        } catch (\Throwable $e) {
            try {
                Storage::disk($disk)->delete($storedPath);
            } catch (\Throwable) {
                // ignore cleanup failure
            }
            throw $e;
        }

        $this->auditService->log(
            action: 'DOCUMENT_TEMPLATE_UPLOADED',
            entityType: 'DocumentTemplate',
            entityId: $template->id,
            after: [
                'criteria_version_id' => $version->id,
                'form_type' => $formType,
                'template_version' => $template->template_version,
                'checksum_sha256' => $checksum,
                'detected_variables' => $detectedVariables,
            ],
            actorId: $actorId
        );

        return $template;
    }

    public function deleteOrArchiveTemplate(string $versionId, string $templateId, ?string $actorId = null): array
    {
        $version = $this->assertVersionExists($versionId);
        $template = DocumentTemplateModel::where('criteria_version_id', $version->id)->find($templateId);
        if (!$template) {
            throw new DomainException('Không tìm thấy mẫu biểu kết xuất', 'DOCUMENT_TEMPLATE_NOT_FOUND', null, 404);
        }

        if ($version->status === 'DRAFT') {
            $disk = $template->file_disk ?: 'local';
            $path = $template->file_reference;
            $template->delete();
            try {
                if ($path && !str_contains($path, '..') && str_starts_with($path, 'document-templates/')) {
                    Storage::disk($disk)->delete($path);
                }
            } catch (\Throwable) {
                // ignore storage cleanup error
            }

            $this->auditService->log(
                action: 'DOCUMENT_TEMPLATE_DELETED',
                entityType: 'DocumentTemplate',
                entityId: $templateId,
                actorId: $actorId
            );

            return ['mode' => 'DELETED', 'id' => $templateId];
        }

        $template->update(['status' => 'ARCHIVED']);
        $this->auditService->log(
            action: 'DOCUMENT_TEMPLATE_ARCHIVED',
            entityType: 'DocumentTemplate',
            entityId: $templateId,
            actorId: $actorId
        );

        return ['mode' => 'ARCHIVED', 'id' => $templateId];
    }

    public function findActiveTemplate(string $versionId, string $formType): ?DocumentTemplateModel
    {
        return DocumentTemplateModel::where('criteria_version_id', $versionId)
            ->where('form_type', strtoupper($formType))
            ->where('status', 'ACTIVE')
            ->latest('created_at')
            ->first();
    }

    private function assertVersionExists(string $versionId): CriteriaVersionModel
    {
        $version = CriteriaVersionModel::find($versionId);
        if (!$version) {
            throw new DomainException('Phiên bản bộ tiêu chí không tồn tại trong hệ thống', 'CRITERIA_VERSION_NOT_FOUND', null, 404);
        }

        return $version;
    }
}
