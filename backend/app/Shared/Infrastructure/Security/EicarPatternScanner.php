<?php

namespace App\Shared\Infrastructure\Security;

use App\Shared\Domain\Contracts\MalwareScannerInterface;
use App\Shared\Domain\ValueObjects\MalwareScanResult;
use ZipArchive;

/**
 * Isolated test-environment malware scanner recognizing the international EICAR test string.
 *
 * The EICAR signature is assembled dynamically at runtime so source files never trigger
 * false positives from host endpoint antivirus software (e.g. Windows Defender).
 */
class EicarPatternScanner implements MalwareScannerInterface
{
    private const MAX_ZIP_ENTRY_SCAN_BYTES = 10485760; // 10 MB per entry

    public static function buildStandardEicarString(): string
    {
        return implode('', [
            'X5O!P%@AP[4\\PZX54(P^)',
            '7CC)7}$EICAR-STANDARD-',
            'ANTIVIRUS-TEST-FILE!$H+H*',
        ]);
    }

    public function scanFile(string $filePath): MalwareScanResult
    {
        $started = microtime(true);

        if (!is_file($filePath) || !is_readable($filePath)) {
            return MalwareScanResult::error('eicar_pattern', 'Không thể đọc tệp để quét chữ ký thử nghiệm.');
        }

        $content = file_get_contents($filePath);
        if ($content === false) {
            return MalwareScanResult::error('eicar_pattern', 'Lỗi đọc tệp nguồn.');
        }

        $directResult = $this->scanBinary($content);
        if ($directResult->isInfected()) {
            return $directResult;
        }

        // Also inspect compressed OOXML/ZIP entries (e.g. EICAR embedded inside .docx)
        if (str_starts_with($content, "PK\x03\x04")) {
            $zip = new ZipArchive;
            if ($zip->open($filePath, ZipArchive::RDONLY) === true) {
                try {
                    $signature = self::buildStandardEicarString();
                    $limit = min($zip->numFiles, 500);
                    for ($i = 0; $i < $limit; $i++) {
                        $stat = $zip->statIndex($i);
                        if (!is_array($stat) || (int) ($stat['size'] ?? 0) > self::MAX_ZIP_ENTRY_SCAN_BYTES) {
                            continue;
                        }
                        $entryData = $zip->getFromIndex($i);
                        if (is_string($entryData) && str_contains($entryData, $signature)) {
                            return MalwareScanResult::infected(
                                'eicar_pattern',
                                'Win.Test.EICAR_HDB-1',
                                round((microtime(true) - $started) * 1000, 2)
                            );
                        }
                    }
                } finally {
                    $zip->close();
                }
            }
        }

        return MalwareScanResult::clean('eicar_pattern', round((microtime(true) - $started) * 1000, 2));
    }

    public function scanBinary(string $binary): MalwareScanResult
    {
        $started = microtime(true);
        if (str_contains($binary, self::buildStandardEicarString())) {
            return MalwareScanResult::infected(
                'eicar_pattern',
                'Win.Test.EICAR_HDB-1',
                round((microtime(true) - $started) * 1000, 2)
            );
        }

        return MalwareScanResult::clean('eicar_pattern', round((microtime(true) - $started) * 1000, 2));
    }
}
