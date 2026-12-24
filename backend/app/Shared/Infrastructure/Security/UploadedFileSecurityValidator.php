<?php

namespace App\Shared\Infrastructure\Security;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Http\UploadedFile;
use ZipArchive;

/**
 * OWASP ASVS V12.1–V12.3 file security validator.
 *
 * Enforces server-side magic-byte MIME detection (never trusting client Content-Type),
 * strict MIME-to-extension mapping, OOXML (.docx) ZIP/macro/zip-bomb inspection,
 * PDF active-script screening, and filename sanitization.
 */
class UploadedFileSecurityValidator
{
    public const DOC_MIME = 'application/msword';

    public const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

    /** @var array<string, string> */
    public const ALLOWED_EVIDENCE_MIME_MAP = [
        'application/pdf' => 'pdf',
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        self::DOCX_MIME => 'docx',
    ];

    public const MAX_EVIDENCE_BYTES = 52428800; // 50 MB

    public const MAX_CIRCULAR_BYTES = 20971520; // 20 MB

    private const DOCX_MAX_ENTRIES = 1000;

    private const DOCX_MAX_UNCOMPRESSED_BYTES = 157286400; // 150 MB

    private const DOCX_MAX_XML_ENTRY_BYTES = 20971520; // 20 MB per XML entry

    private const DOCX_MAX_COMPRESSION_RATIO = 100.0;

    private const DOCX_RATIO_CHECK_THRESHOLD_BYTES = 10485760; // 10 MB

    private const STREAM_SCAN_CHUNK_BYTES = 1048576; // 1 MB chunked scan

    private const STREAM_SCAN_OVERLAP_BYTES = 64;

    /**
     * Validate an uploaded OCOP evidence file and return canonical server-verified metadata.
     *
     * @return array{mime_type: string, extension: string, safe_original_name: string, file_size: int}
     */
    public function validateEvidenceFile(UploadedFile $file, int $maxBytes = self::MAX_EVIDENCE_BYTES): array
    {
        $realPath = $file->getRealPath();
        if ($realPath === false || !is_file($realPath) || !is_readable($realPath)) {
            throw new DomainException(
                'Không thể đọc tệp tải lên để kiểm tra an toàn.',
                'ERR_FILE_UNREADABLE',
                null,
                422
            );
        }

        $fileSize = filesize($realPath);
        if ($fileSize === false || $fileSize <= 0) {
            throw new DomainException(
                'Tệp tải lên rỗng hoặc không hợp lệ.',
                'ERR_EMPTY_FILE',
                null,
                422
            );
        }

        if ($fileSize > $maxBytes) {
            throw new DomainException(
                'Dung lượng file vượt quá giới hạn tối đa 50MB',
                'FILE_TOO_LARGE',
                null,
                422
            );
        }

        $headBytes = $this->readFileHead($realPath, 8192);
        $this->assertNoDangerousExecutableSignature($headBytes);

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = strtolower(trim((string) $finfo->file($realPath)));
        $rawOriginalExt = strtolower((string) $file->getClientOriginalExtension());

        // Resolve canonical MIME & perform format-specific structural verification
        $resolvedMime = $this->resolveAndVerifyMime($realPath, $headBytes, $detectedMime, $rawOriginalExt);
        $canonicalExt = self::ALLOWED_EVIDENCE_MIME_MAP[$resolvedMime];

        $safeOriginalName = $this->sanitizeFilename((string) $file->getClientOriginalName(), $canonicalExt);

        return [
            'mime_type' => $resolvedMime,
            'extension' => $canonicalExt,
            'safe_original_name' => $safeOriginalName,
            'file_size' => $fileSize,
        ];
    }

    /**
     * Validate an uploaded official circular document (PDF, DOCX, or legacy OLE2 DOC)
     * using magic-byte detection and structural OWASP ASVS V12 checks.
     *
     * @return array{mime_type: string, extension: string, safe_original_name: string, file_size: int}
     */
    public function validateCircularDocumentFile(UploadedFile $file, int $maxBytes = self::MAX_CIRCULAR_BYTES): array
    {
        $realPath = $file->getRealPath();
        if ($realPath === false || !is_file($realPath) || !is_readable($realPath)) {
            throw new DomainException(
                'Không thể đọc tệp Thông tư tải lên để kiểm tra an toàn.',
                'ERR_FILE_UNREADABLE',
                null,
                422
            );
        }

        $fileSize = filesize($realPath);
        if ($fileSize === false || $fileSize <= 0) {
            throw new DomainException(
                'Tệp Thông tư tải lên rỗng hoặc không đọc được.',
                'EMPTY_UPLOAD_FILE',
                null,
                422
            );
        }

        if ($fileSize > $maxBytes) {
            throw new DomainException(
                'Kích thước tệp Thông tư vượt quá giới hạn cho phép.',
                'FILE_TOO_LARGE',
                null,
                422
            );
        }

        $headBytes = $this->readFileHead($realPath, 8192);
        $this->assertNoDangerousExecutableSignature($headBytes);

        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detectedMime = strtolower(trim((string) $finfo->file($realPath)));
        $rawOriginalExt = strtolower((string) $file->getClientOriginalExtension());

        if ($detectedMime === 'application/pdf') {
            $this->assertValidPdf($realPath, $headBytes);

            return [
                'mime_type' => 'application/pdf',
                'extension' => 'pdf',
                'safe_original_name' => $this->sanitizeFilename((string) $file->getClientOriginalName(), 'pdf'),
                'file_size' => $fileSize,
            ];
        }

        if ($detectedMime === self::DOCX_MIME || ($detectedMime === 'application/zip' && $rawOriginalExt === 'docx')) {
            $this->assertValidSafeDocx($realPath);

            return [
                'mime_type' => self::DOCX_MIME,
                'extension' => 'docx',
                'safe_original_name' => $this->sanitizeFilename((string) $file->getClientOriginalName(), 'docx'),
                'file_size' => $fileSize,
            ];
        }

        if ($detectedMime === self::DOC_MIME || ($detectedMime === 'application/x-ole-storage' && $rawOriginalExt === 'doc')) {
            $this->assertValidLegacyDoc($realPath, $headBytes);

            return [
                'mime_type' => self::DOC_MIME,
                'extension' => 'doc',
                'safe_original_name' => $this->sanitizeFilename((string) $file->getClientOriginalName(), 'doc'),
                'file_size' => $fileSize,
            ];
        }

        throw new DomainException(
            "Nội dung tệp Thông tư không hợp lệ hoặc không được hỗ trợ ({$detectedMime}). Chỉ chấp nhận PDF, DOC, DOCX.",
            'ERR_INVALID_FILE_CONTENT',
            null,
            422
        );
    }

    /**
     * Sanitize an arbitrary display/download filename against header injection & path traversal.
     */
    public function sanitizeFilename(string $originalName, string $fallbackExtension): string
    {
        // Normalize Windows and POSIX separators before extracting basename
        $normalized = str_replace('\\', '/', $originalName);
        $base = basename($normalized);

        // Strip control characters, quotes, path traversal dots, and angle brackets
        $clean = preg_replace('/[\r\n\x00-\x1F\x7F"<>|:*?\/\\\\]+/', '_', $base) ?? '';
        $clean = str_replace('..', '_', $clean);
        $clean = trim($clean, " .\t_");

        if ($clean === '') {
            return "evidence.{$fallbackExtension}";
        }

        // Enforce maximum safe length while preserving canonical extension
        $clean = mb_substr($clean, 0, 180);
        $expectedSuffix = ".{$fallbackExtension}";
        if (!str_ends_with(strtolower($clean), $expectedSuffix)) {
            $stem = pathinfo($clean, PATHINFO_FILENAME);
            $stem = trim((string) preg_replace('/[^a-zA-Z0-9_\-\p{L} ]/u', '_', $stem), ' _');
            $clean = ($stem !== '' ? mb_substr($stem, 0, 160) : 'evidence').$expectedSuffix;
        }

        return $clean;
    }

    private function resolveAndVerifyMime(
        string $realPath,
        string $headBytes,
        string $detectedMime,
        string $rawOriginalExt
    ): string {
        // 1. PDF verification
        if ($detectedMime === 'application/pdf') {
            $this->assertValidPdf($realPath, $headBytes);

            return 'application/pdf';
        }

        // 2. JPEG verification
        if ($detectedMime === 'image/jpeg' || $detectedMime === 'image/jpg') {
            $this->assertValidJpeg($realPath, $headBytes);

            return 'image/jpeg';
        }

        // 3. PNG verification
        if ($detectedMime === 'image/png') {
            $this->assertValidPng($realPath, $headBytes);

            return 'image/png';
        }

        // 4. DOCX verification (libmagic may return either DOCX MIME or application/zip)
        if ($detectedMime === self::DOCX_MIME || ($detectedMime === 'application/zip' && $rawOriginalExt === 'docx')) {
            $this->assertValidSafeDocx($realPath);

            return self::DOCX_MIME;
        }

        throw new DomainException(
            "Nội dung tệp tải lên không hợp lệ hoặc không được hỗ trợ ({$detectedMime}). Chỉ chấp nhận PDF, JPEG, PNG, DOCX.",
            'ERR_INVALID_FILE_CONTENT',
            null,
            422
        );
    }

    private function assertNoDangerousExecutableSignature(string $headBytes): void
    {
        $trimmed = ltrim($headBytes);
        $lowerHead = strtolower(substr($trimmed, 0, 1024));

        // Reject Windows PE, Linux ELF, Mach-O binaries, and Unix shell scripts
        if (
            str_starts_with($headBytes, 'MZ')
            || str_starts_with($headBytes, "\x7FELF")
            || str_starts_with($headBytes, "\xFE\xED\xFA\xCE")
            || str_starts_with($headBytes, "\xCE\xFA\xED\xFE")
            || str_starts_with($headBytes, "\xCF\xFA\xED\xFE")
            || str_starts_with($trimmed, '#!')
        ) {
            throw new DomainException(
                'Tệp tải lên chứa chữ ký mã thực thi không được phép.',
                'ERR_MALICIOUS_FILE_SIGNATURE',
                null,
                422
            );
        }

        // Reject PHP, HTML, SVG, or script tags at file start
        if (
            str_contains($lowerHead, '<?php')
            || str_contains($lowerHead, '<?=')
            || preg_match('/^<\s*(!doctype\s+html|html|script|svg|iframe|object|embed)\b/i', $lowerHead) === 1
        ) {
            throw new DomainException(
                'Tệp tải lên chứa mã kịch bản hoặc định dạng web không được phép.',
                'ERR_MALICIOUS_FILE_SIGNATURE',
                null,
                422
            );
        }
    }

    private function assertValidPdf(string $realPath, string $headBytes): void
    {
        if (!str_contains(substr($headBytes, 0, 1024), '%PDF-')) {
            throw new DomainException(
                'Tệp PDF không có chữ ký định dạng hợp lệ (%PDF-).',
                'ERR_INVALID_PDF_HEADER',
                null,
                422
            );
        }

        // Stream-scan PDF in fixed-size chunks to avoid memory exhaustion on large files (<= 50MB)
        if ($this->fileMatchesPattern($realPath, '/<\?(?:php|=)/i')) {
            throw new DomainException(
                'Phát hiện mã kịch bản nhúng bất thường trong tệp PDF.',
                'ERR_MALICIOUS_FILE_SIGNATURE',
                null,
                422
            );
        }

        if ($this->fileMatchesPattern($realPath, '/\/(?:JavaScript|JS|Launch)\b/i')) {
            throw new DomainException(
                'Tệp PDF chứa hành động thực thi hoặc JavaScript nhúng không được phép.',
                'ERR_UNSAFE_PDF_ACTIVE_CONTENT',
                null,
                422
            );
        }
    }

    private function assertValidLegacyDoc(string $realPath, string $headBytes): void
    {
        // OLE2 Compound Document magic header: D0 CF 11 E0 A1 B1 1A E1
        if (!str_starts_with($headBytes, "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1")) {
            throw new DomainException(
                'Tệp Word (.doc) không có chữ ký định dạng OLE2 hợp lệ.',
                'ERR_INVALID_DOC_HEADER',
                null,
                422
            );
        }

        if ($this->fileMatchesPattern($realPath, '/<\?(?:php|=)/i')) {
            throw new DomainException(
                'Phát hiện mã kịch bản nhúng bất thường trong tệp Word.',
                'ERR_MALICIOUS_FILE_SIGNATURE',
                null,
                422
            );
        }
    }

    private function assertValidJpeg(string $realPath, string $headBytes): void
    {
        if (!str_starts_with($headBytes, "\xFF\xD8\xFF")) {
            throw new DomainException(
                'Tệp ảnh JPEG không có chữ ký định dạng hợp lệ.',
                'ERR_INVALID_IMAGE_HEADER',
                null,
                422
            );
        }

        $this->assertNoEmbeddedPhpTag($realPath);
    }

    private function assertValidPng(string $realPath, string $headBytes): void
    {
        if (!str_starts_with($headBytes, "\x89PNG\r\n\x1A\n")) {
            throw new DomainException(
                'Tệp ảnh PNG không có chữ ký định dạng hợp lệ.',
                'ERR_INVALID_IMAGE_HEADER',
                null,
                422
            );
        }

        $this->assertNoEmbeddedPhpTag($realPath);
    }

    private function assertNoEmbeddedPhpTag(string $realPath): void
    {
        if ($this->fileMatchesPattern($realPath, '/<\?(?:php|=)/i')) {
            throw new DomainException(
                'Phát hiện mã kịch bản nhúng bất thường trong tệp hình ảnh.',
                'ERR_MALICIOUS_FILE_SIGNATURE',
                null,
                422
            );
        }
    }

    private function assertValidSafeDocx(string $realPath): void
    {
        $zip = new ZipArchive;
        $openResult = $zip->open($realPath, ZipArchive::RDONLY);
        if ($openResult !== true) {
            throw new DomainException(
                'Tệp DOCX không có cấu trúc tài liệu hợp lệ.',
                'ERR_INVALID_DOCX_STRUCTURE',
                null,
                422
            );
        }

        try {
            $numFiles = $zip->numFiles;
            if ($numFiles <= 0 || $numFiles > self::DOCX_MAX_ENTRIES) {
                throw new DomainException(
                    'Tệp DOCX chứa số lượng thành phần bất thường (nguy cơ Zip Bomb).',
                    'ERR_DOCX_ZIP_BOMB',
                    null,
                    422
                );
            }

            $hasContentTypes = false;
            $hasWordDocument = false;
            $totalUncompressed = 0;
            $compressedFileSize = max(1, (int) filesize($realPath));
            $xmlEntriesToInspect = [];

            for ($i = 0; $i < $numFiles; $i++) {
                $stat = $zip->statIndex($i);
                if (!is_array($stat) || !isset($stat['name'])) {
                    continue;
                }

                $entryName = (string) $stat['name'];
                $lowerEntry = strtolower($entryName);

                // Zip Slip / Path Traversal defense
                if (
                    str_contains($entryName, '..')
                    || str_starts_with($entryName, '/')
                    || str_starts_with($entryName, '\\')
                    || str_contains($entryName, "\0")
                ) {
                    throw new DomainException(
                        'Tệp DOCX chứa đường dẫn nội bộ không an toàn (Path Traversal).',
                        'ERR_DOCX_PATH_TRAVERSAL',
                        null,
                        422
                    );
                }

                // Macro VBA blocking
                if (
                    str_contains($lowerEntry, 'vbaproject.bin')
                    || str_contains($lowerEntry, 'vbadata.xml')
                    || preg_match('/^word\/.*macro.*\.(bin|xml)$/i', $entryName) === 1
                    || str_ends_with($lowerEntry, '.exe')
                    || str_ends_with($lowerEntry, '.dll')
                    || str_ends_with($lowerEntry, '.js')
                    || str_ends_with($lowerEntry, '.vbs')
                    || str_ends_with($lowerEntry, '.ps1')
                ) {
                    throw new DomainException(
                        'Tệp DOCX chứa Macro VBA hoặc tệp nhúng thực thi không được phép.',
                        'ERR_DOCX_MACRO_FORBIDDEN',
                        null,
                        422
                    );
                }

                $entrySize = (int) ($stat['size'] ?? 0);
                if ($entrySize < 0) {
                    throw new DomainException('Cấu trúc kích thước tệp DOCX không hợp lệ.', 'ERR_INVALID_DOCX_STRUCTURE', null, 422);
                }

                $totalUncompressed += $entrySize;
                if ($totalUncompressed > self::DOCX_MAX_UNCOMPRESSED_BYTES) {
                    throw new DomainException(
                        'Tệp DOCX vượt quá ngưỡng dung lượng giải nén an toàn (Zip Bomb).',
                        'ERR_DOCX_ZIP_BOMB',
                        null,
                        422
                    );
                }

                if ($entryName === '[Content_Types].xml') {
                    $hasContentTypes = true;
                } elseif ($entryName === 'word/document.xml') {
                    $hasWordDocument = true;
                }

                if (str_ends_with($lowerEntry, '.xml') || str_ends_with($lowerEntry, '.rels')) {
                    if ($entrySize > self::DOCX_MAX_XML_ENTRY_BYTES) {
                        throw new DomainException(
                            'Thành phần XML trong tệp DOCX vượt quá kích thước an toàn (nguy cơ Zip Bomb).',
                            'ERR_DOCX_ZIP_BOMB',
                            null,
                            422
                        );
                    }
                    $xmlEntriesToInspect[] = $entryName;
                }
            }

            if (
                $totalUncompressed > self::DOCX_RATIO_CHECK_THRESHOLD_BYTES
                && ($totalUncompressed / $compressedFileSize) > self::DOCX_MAX_COMPRESSION_RATIO
            ) {
                throw new DomainException(
                    'Tệp DOCX có tỷ lệ nén bất thường (nguy cơ Zip Bomb).',
                    'ERR_DOCX_ZIP_BOMB',
                    null,
                    422
                );
            }

            if (!$hasContentTypes || !$hasWordDocument) {
                throw new DomainException(
                    'Tệp tải lên không phải tài liệu Word (.docx) hợp lệ.',
                    'ERR_INVALID_DOCX_STRUCTURE',
                    null,
                    422
                );
            }

            // Inspect EVERY .xml and .rels entry inside the OOXML archive for macro-enabled MIME or XXE DTD declarations
            foreach ($xmlEntriesToInspect as $xmlEntry) {
                $xmlBody = $zip->getFromName($xmlEntry);
                if (!is_string($xmlBody)) {
                    throw new DomainException('Không thể đọc cấu trúc XML trong tệp DOCX.', 'ERR_INVALID_DOCX_STRUCTURE', null, 422);
                }

                if (stripos($xmlBody, 'macroEnabled') !== false) {
                    throw new DomainException(
                        'Không chấp nhận tài liệu Word có hỗ trợ Macro (.docm / macroEnabled).',
                        'ERR_DOCX_MACRO_FORBIDDEN',
                        null,
                        422
                    );
                }

                if (preg_match('/<!\s*(DOCTYPE|ENTITY)\b/i', $xmlBody) === 1) {
                    throw new DomainException(
                        'Tệp DOCX chứa khai báo XML Entity/DTD không an toàn (nguy cơ XXE).',
                        'ERR_DOCX_XXE_FORBIDDEN',
                        null,
                        422
                    );
                }
            }
        } finally {
            $zip->close();
        }
    }

    private function fileMatchesPattern(string $realPath, string $regex): bool
    {
        $handle = fopen($realPath, 'rb');
        if ($handle === false) {
            throw new DomainException('Không thể đọc nội dung tệp để kiểm tra an toàn.', 'ERR_FILE_UNREADABLE', null, 422);
        }

        try {
            $tail = '';
            while (!feof($handle)) {
                $chunk = fread($handle, self::STREAM_SCAN_CHUNK_BYTES);
                if ($chunk === false || $chunk === '') {
                    break;
                }

                $window = $tail.$chunk;
                if (preg_match($regex, $window) === 1) {
                    return true;
                }

                $tail = strlen($window) > self::STREAM_SCAN_OVERLAP_BYTES
                    ? substr($window, -self::STREAM_SCAN_OVERLAP_BYTES)
                    : $window;
            }

            return false;
        } finally {
            fclose($handle);
        }
    }

    private function readFileHead(string $realPath, int $bytes): string
    {
        $handle = fopen($realPath, 'rb');
        if ($handle === false) {
            return '';
        }

        try {
            return (string) fread($handle, $bytes);
        } finally {
            fclose($handle);
        }
    }
}
