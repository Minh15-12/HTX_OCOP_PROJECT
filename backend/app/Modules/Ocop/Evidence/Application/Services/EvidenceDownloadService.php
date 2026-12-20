<?php

namespace Modules\Ocop\Evidence\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;

class EvidenceDownloadService
{
    public function __construct(
        private readonly EvidenceVersionService $versionService
    ) {}

    public function generateSignedUrl(string $evidenceId, int $expirationMinutes = 30): array
    {
        $evidence = $this->versionService->getEvidenceById($evidenceId);
        $version = $evidence->currentVersion;

        if (!$version) {
            throw new DomainException('Minh chứng chưa có phiên bản file vật lý', 'EVIDENCE_FILE_MISSING', null, 404);
        }

        // Generate temporary signed route URL
        $signedUrl = URL::temporarySignedRoute(
            'api.ocop.evidences.file-stream',
            now()->addMinutes($expirationMinutes),
            ['id' => $evidence->id]
        );

        return [
            'evidence_id' => $evidence->id,
            'file_name' => $version->file_name,
            'mime_type' => $version->mime_type,
            'file_size' => (int) $version->file_size,
            'checksum' => $version->checksum,
            'signed_url' => $signedUrl,
            'expires_at' => now()->addMinutes($expirationMinutes)->toIso8601String(),
        ];
    }

    public function getPhysicalFileStream(string $evidenceId)
    {
        $evidence = $this->versionService->getEvidenceById($evidenceId);
        $version = $evidence->currentVersion;

        if (!$version) {
            throw new DomainException('Minh chứng chưa có phiên bản file vật lý', 'EVIDENCE_FILE_MISSING', null, 404);
        }

        // Path Traversal Defense
        $ref = $version->file_reference;
        if (str_contains($ref, '..') || str_starts_with($ref, '/') || str_starts_with($ref, '\\')) {
            throw new DomainException('Đường dẫn tệp vật lý không hợp lệ', 'INVALID_FILE_REFERENCE', null, 400);
        }

        $disk = config('filesystems.evidence_disk', 'local');

        $existsOnConfiguredDisk = false;
        try {
            $existsOnConfiguredDisk = Storage::disk($disk)->exists($ref);
        } catch (\Throwable) {
            // Remote object storage (MinIO/S3) unavailable — fall back to local disk
            $existsOnConfiguredDisk = false;
        }

        if (!$existsOnConfiguredDisk) {
            // Check fallback on local disk if previously stored locally
            if ($disk !== 'local' && Storage::disk('local')->exists($ref)) {
                $disk = 'local';
            } else {
                throw new DomainException('File vật lý không tồn tại trên hệ thống lưu trữ', 'FILE_NOT_FOUND', null, 404);
            }
        }

        // Verify SHA-256 file integrity before streaming (tamper detection)
        if (!empty($version->checksum) && preg_match('/^[a-f0-9]{64}$/i', (string) $version->checksum) === 1) {
            $actualBytes = Storage::disk($disk)->get($ref);
            $actualHash = hash('sha256', (string) $actualBytes);
            if (!hash_equals(strtolower((string) $version->checksum), $actualHash)) {
                throw new DomainException(
                    'Tệp minh chứng vật lý không khớp mã băm SHA-256 đã lưu trữ (nguy cơ bị sửa đổi trái phép)',
                    'EVIDENCE_CHECKSUM_MISMATCH',
                    null,
                    409
                );
            }
        }

        $safeFileName = preg_replace('/[\r\n\x00-\x1F"]+/', '_', basename((string) $version->file_name)) ?: basename($ref);

        $isSafePreviewable = $version->mime_type === 'application/pdf'
            || str_starts_with((string) $version->mime_type, 'image/');
        $cspHeader = $isSafePreviewable
            ? "default-src 'none'; object-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; frame-ancestors 'self'"
            : "default-src 'none'; sandbox";

        return Storage::disk($disk)->response(
            $ref,
            $safeFileName,
            [
                'Content-Type' => $version->mime_type,
                'Content-Disposition' => 'inline; filename="'.$safeFileName.'"',
                'X-Content-Type-Options' => 'nosniff',
                'Content-Security-Policy' => $cspHeader,
                'Cache-Control' => 'private, no-cache, no-store, must-revalidate',
                'Pragma' => 'no-cache',
            ]
        );
    }
}
