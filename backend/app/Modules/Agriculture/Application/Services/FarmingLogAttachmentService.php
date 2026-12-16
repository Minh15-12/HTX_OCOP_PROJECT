<?php

namespace Modules\Agriculture\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

/**
 * Handles secure storage of field evidence photos (MinIO S3 with local fallback),
 * MIME magic-byte validation, and SHA-256 duplicate-image detection per cooperative tenant.
 */
class FarmingLogAttachmentService
{
    private const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

    private const ALLOWED_MIMES = [
        'image/jpeg' => 'jpg',
        'image/jpg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
    ];

    /**
     * Validate, store, and hash incoming attachment references for a farming log.
     *
     * @param  array<int, mixed>  $rawReferences
     * @return array{records: array<int, array<string, mixed>>, has_duplicate_hash: bool, duplicate_sources: array<int, array<string, mixed>>}
     */
    public function processAndStore(
        string $logId,
        string $cooperativeId,
        array $rawReferences,
        string $defaultRole = 'FIELD_EVIDENCE'
    ): array {
        $records = [];
        $duplicateSources = [];
        $hasTable = Schema::hasTable('farming_log_attachments');

        foreach ($rawReferences as $rawItem) {
            if ($rawItem === null || $rawItem === '') {
                continue;
            }

            $role = $defaultRole;
            $rawValue = $rawItem;

            if (is_array($rawItem)) {
                $rawValue = $rawItem['data'] ?? $rawItem['url'] ?? $rawItem['path'] ?? null;
                $role = $rawItem['role'] ?? $defaultRole;
            }

            if (!is_string($rawValue) || trim($rawValue) === '') {
                continue;
            }

            $rawValue = trim($rawValue);
            $attachmentId = (string) Str::uuid();
            $storageDisk = (string) config('filesystems.evidence_disk', 'local');
            $storagePath = $rawValue;
            $mimeType = 'text/uri-list';
            $fileSize = strlen($rawValue);
            $sha256 = hash('sha256', 'ref:'.$rawValue);

            if (str_starts_with($rawValue, 'data:')) {
                $parsed = $this->parseAndValidateDataUrl($rawValue);
                $binary = $parsed['binary'];

                // Synchronous malware scan (Method 2A) before writing to storage or DB
                app(MalwareScanGuard::class)->assertBinaryClean(
                    binary: $binary,
                    cooperativeId: $cooperativeId,
                    context: 'FarmingLogAttachment',
                    entityId: $logId,
                    fileName: "farming_log_{$attachmentId}.{$parsed['ext']}"
                );

                $mimeType = $parsed['mime'];
                $ext = $parsed['ext'];
                $fileSize = strlen($binary);
                $sha256 = hash('sha256', $binary);

                $ym = now()->format('Y-m');
                $storagePath = "farming-logs/{$cooperativeId}/{$ym}/{$attachmentId}.{$ext}";
                $storageDisk = $this->writeToDiskWithFallback($storageDisk, $storagePath, $binary);
            }

            $isDuplicate = false;
            $duplicateOfLogId = null;

            if ($hasTable) {
                $existing = DB::table('farming_log_attachments as fla')
                    ->join('farming_logs as fl', 'fl.id', '=', 'fla.farming_log_id')
                    ->where('fla.cooperative_id', $cooperativeId)
                    ->where('fla.sha256_hash', $sha256)
                    ->where('fla.farming_log_id', '!=', $logId)
                    ->whereNotIn('fl.status', ['VOIDED', 'REJECTED'])
                    ->select('fla.farming_log_id', 'fl.activity_date', 'fl.plot_id')
                    ->first();

                if ($existing) {
                    $isDuplicate = true;
                    $duplicateOfLogId = (string) $existing->farming_log_id;
                    $duplicateSources[] = [
                        'sha256_hash' => $sha256,
                        'duplicate_of_log_id' => $duplicateOfLogId,
                        'original_activity_date' => $existing->activity_date,
                    ];
                }

                DB::table('farming_log_attachments')->insert([
                    'id' => $attachmentId,
                    'cooperative_id' => $cooperativeId,
                    'farming_log_id' => $logId,
                    'storage_disk' => $storageDisk,
                    'storage_path' => $storagePath,
                    'sha256_hash' => $sha256,
                    'mime_type' => $mimeType,
                    'file_size_bytes' => $fileSize,
                    'attachment_role' => $role,
                    'is_duplicate_hash' => $isDuplicate,
                    'duplicate_of_log_id' => $duplicateOfLogId,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            $records[] = [
                'id' => $attachmentId,
                'storage_disk' => $storageDisk,
                'storage_path' => $storagePath,
                'sha256_hash' => $sha256,
                'mime_type' => $mimeType,
                'file_size_bytes' => $fileSize,
                'attachment_role' => $role,
                'is_duplicate_hash' => $isDuplicate,
                'duplicate_of_log_id' => $duplicateOfLogId,
            ];
        }

        return [
            'records' => $records,
            'has_duplicate_hash' => !empty($duplicateSources),
            'duplicate_sources' => $duplicateSources,
        ];
    }

    /**
     * Detect whether any attachment in an existing list has a duplicate hash inside the tenant.
     *
     * @return array{binary: string, mime: string, ext: string}
     */
    public function parseAndValidateDataUrl(string $dataUrl): array
    {
        if (!preg_match('/^data:([a-zA-Z0-9.+\-\/]+);base64,(.+)$/s', $dataUrl, $matches)) {
            throw new DomainException(
                'Định dạng ảnh đính kèm không hợp lệ (DataURL base64 sai cú pháp).',
                'ERR_INVALID_ATTACHMENT_FORMAT',
                null,
                422
            );
        }

        $declaredMime = strtolower(trim($matches[1]));
        if (!isset(self::ALLOWED_MIMES[$declaredMime])) {
            throw new DomainException(
                'Chỉ chấp nhận ảnh hiện trường định dạng JPEG, PNG hoặc WEBP.',
                'ERR_UNSUPPORTED_ATTACHMENT_MIME',
                null,
                422
            );
        }

        $binary = base64_decode($matches[2], true);
        if ($binary === false || $binary === '') {
            throw new DomainException(
                'Không thể giải mã dữ liệu ảnh đính kèm.',
                'ERR_CORRUPTED_ATTACHMENT',
                null,
                422
            );
        }

        if (strlen($binary) > self::MAX_BYTES) {
            throw new DomainException(
                'Dung lượng ảnh hiện trường vượt quá giới hạn 5MB.',
                'ERR_ATTACHMENT_TOO_LARGE',
                null,
                422
            );
        }

        // Magic-byte MIME verification to reject spoofed non-image payloads
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = strtolower((string) $finfo->buffer($binary));
        if (!isset(self::ALLOWED_MIMES[$detectedMime])) {
            throw new DomainException(
                "Nội dung tệp tải lên không khớp định dạng ảnh hợp lệ ({$detectedMime}).",
                'ERR_INVALID_ATTACHMENT_CONTENT',
                null,
                422
            );
        }

        return [
            'binary' => $binary,
            'mime' => $detectedMime,
            'ext' => self::ALLOWED_MIMES[$detectedMime],
        ];
    }

    private function writeToDiskWithFallback(string $preferredDisk, string $path, string $binary): string
    {
        try {
            $ok = Storage::disk($preferredDisk)->put($path, $binary);
            if ($ok !== false) {
                return $preferredDisk;
            }
        } catch (\Throwable $e) {
            Log::warning("Attachment write failed on disk [{$preferredDisk}], falling back to local: ".$e->getMessage());
        }

        if ($preferredDisk !== 'local') {
            Storage::disk('local')->put($path, $binary);

            return 'local';
        }

        throw new DomainException('Không thể lưu tệp ảnh hiện trường vào kho lưu trữ.', 'ERR_ATTACHMENT_STORAGE_FAILED', null, 500);
    }

    /**
     * Build a relative HMAC-signed streaming URL for a stored binary attachment
     * so JSON list responses do not serialize multi-megabyte Base64 strings.
     */
    public static function generateSignedStreamUrl(object $attachment, int $expirationMinutes = 240): ?string
    {
        $path = trim((string) ($attachment->storage_path ?? ''));
        $mime = strtolower((string) ($attachment->mime_type ?? ''));

        if ($path === '') {
            return null;
        }

        if (str_starts_with($path, 'http://') || str_starts_with($path, 'https://') || str_starts_with($path, '/')) {
            return $path;
        }

        if (str_starts_with($path, 'data:')) {
            return $path;
        }

        if (!str_starts_with($mime, 'image/')) {
            return null;
        }

        return URL::temporarySignedRoute(
            'api.farming-logs.attachments.stream',
            now()->addMinutes($expirationMinutes),
            [
                'id' => (string) $attachment->id,
                'log' => (string) $attachment->farming_log_id,
                'coop' => (string) $attachment->cooperative_id,
            ],
            false
        );
    }

    /**
     * Stream physical attachment image after verifying tenant-bound HMAC query params and SHA-256 integrity.
     */
    public function streamAttachmentFile(string $attachmentId, ?string $expectedCoopId, ?string $expectedLogId)
    {
        if (!$expectedCoopId || !$expectedLogId || !Schema::hasTable('farming_log_attachments')) {
            throw new DomainException('Yêu cầu truy cập ảnh hiện trường thiếu thông tin định danh hợp lệ.', 'ERR_INVALID_ATTACHMENT_SIGNATURE', null, 403);
        }

        $record = DB::table('farming_log_attachments')
            ->where('id', $attachmentId)
            ->where('cooperative_id', $expectedCoopId)
            ->where('farming_log_id', $expectedLogId)
            ->first();

        if (!$record) {
            throw new DomainException('Ảnh minh chứng hiện trường không tồn tại hoặc không thuộc Hợp tác xã được cấp phép.', 'ATTACHMENT_NOT_FOUND', null, 404);
        }

        $path = (string) $record->storage_path;
        if ($path === '' || str_contains($path, '..') || str_starts_with($path, '/') || str_starts_with($path, '\\')) {
            throw new DomainException('Đường dẫn lưu trữ ảnh hiện trường không hợp lệ.', 'INVALID_FILE_REFERENCE', null, 400);
        }

        $disk = (string) ($record->storage_disk ?: config('filesystems.evidence_disk', 'local'));
        if (!Storage::disk($disk)->exists($path)) {
            if ($disk !== 'local' && Storage::disk('local')->exists($path)) {
                $disk = 'local';
            } else {
                throw new DomainException('Tệp ảnh vật lý không tồn tại trên kho lưu trữ.', 'FILE_NOT_FOUND', null, 404);
            }
        }

        if (!empty($record->sha256_hash) && preg_match('/^[a-f0-9]{64}$/i', (string) $record->sha256_hash) === 1) {
            $bytes = Storage::disk($disk)->get($path);
            $actualHash = hash('sha256', (string) $bytes);
            if (!hash_equals(strtolower((string) $record->sha256_hash), $actualHash)) {
                throw new DomainException(
                    'Ảnh hiện trường vật lý không khớp mã băm SHA-256 gốc.',
                    'ATTACHMENT_CHECKSUM_MISMATCH',
                    null,
                    409
                );
            }
        }

        $safeName = preg_replace('/[\r\n\x00-\x1F"]+/', '_', basename($path)) ?: 'evidence.jpg';

        return Storage::disk($disk)->response(
            $path,
            $safeName,
            [
                'Content-Type' => $record->mime_type ?: 'image/jpeg',
                'X-Content-Type-Options' => 'nosniff',
                'Content-Security-Policy' => "default-src 'none'; img-src 'self' data:; sandbox",
                'Cache-Control' => 'private, max-age=3600',
            ]
        );
    }
}
