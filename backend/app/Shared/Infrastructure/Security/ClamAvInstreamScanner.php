<?php

namespace App\Shared\Infrastructure\Security;

use App\Shared\Domain\Contracts\MalwareScannerInterface;
use App\Shared\Domain\ValueObjects\MalwareScanResult;

/**
 * ClamAV TCP clamd scanner using the zINSTREAM protocol.
 *
 * Streams chunks over an internal Docker TCP socket (default clamav:3310) so PHP and clamd
 * do not need to share filesystem volumes and payloads never touch shared temp directories.
 */
class ClamAvInstreamScanner implements MalwareScannerInterface
{
    public function __construct(
        private readonly string $host = '127.0.0.1',
        private readonly int $port = 3310,
        private readonly int $timeoutSeconds = 15,
        private readonly int $chunkBytes = 65536
    ) {}

    public function scanFile(string $filePath): MalwareScanResult
    {
        $started = microtime(true);

        if (!is_file($filePath) || !is_readable($filePath)) {
            return MalwareScanResult::error('clamav', 'Không thể mở tệp nguồn để quét mã độc.', $this->elapsedMs($started));
        }

        $handle = fopen($filePath, 'rb');
        if ($handle === false) {
            return MalwareScanResult::error('clamav', 'Không thể mở luồng đọc tệp để quét mã độc.', $this->elapsedMs($started));
        }

        try {
            return $this->streamResource($handle, $started);
        } finally {
            fclose($handle);
        }
    }

    public function scanBinary(string $binary): MalwareScanResult
    {
        $started = microtime(true);
        $handle = fopen('php://temp', 'r+b');
        if ($handle === false) {
            return MalwareScanResult::error('clamav', 'Không thể tạo bộ đệm tạm để quét mã độc.', $this->elapsedMs($started));
        }

        try {
            fwrite($handle, $binary);
            rewind($handle);

            return $this->streamResource($handle, $started);
        } finally {
            fclose($handle);
        }
    }

    /**
     * @param  resource  $resource
     */
    private function streamResource($resource, float $started): MalwareScanResult
    {
        $errno = 0;
        $errstr = '';
        $socket = @stream_socket_client(
            "tcp://{$this->host}:{$this->port}",
            $errno,
            $errstr,
            $this->timeoutSeconds
        );

        if ($socket === false) {
            return MalwareScanResult::error(
                'clamav',
                "Không thể kết nối dịch vụ ClamAV ({$this->host}:{$this->port}): {$errstr} ({$errno})",
                $this->elapsedMs($started)
            );
        }

        try {
            stream_set_timeout($socket, $this->timeoutSeconds);

            if ($this->writeAll($socket, "zINSTREAM\0") === false) {
                return MalwareScanResult::error('clamav', 'Lỗi gửi lệnh zINSTREAM tới ClamAV.', $this->elapsedMs($started));
            }

            while (!feof($resource)) {
                $chunk = fread($resource, max(4096, $this->chunkBytes));
                if ($chunk === false) {
                    return MalwareScanResult::error('clamav', 'Lỗi đọc luồng dữ liệu tệp khi gửi tới ClamAV.', $this->elapsedMs($started));
                }

                $length = strlen($chunk);
                if ($length === 0) {
                    continue;
                }

                if ($this->writeAll($socket, pack('N', $length).$chunk) === false) {
                    return MalwareScanResult::error('clamav', 'Lỗi truyền gói dữ liệu tệp tới ClamAV.', $this->elapsedMs($started));
                }
            }

            // Send zero-length terminator chunk
            if ($this->writeAll($socket, pack('N', 0)) === false) {
                return MalwareScanResult::error('clamav', 'Lỗi kết thúc phiên truyền zINSTREAM tới ClamAV.', $this->elapsedMs($started));
            }

            $rawResponse = '';
            while (!feof($socket)) {
                $part = fread($socket, 4096);
                if ($part === false) {
                    break;
                }
                $rawResponse .= $part;
                if (str_contains($rawResponse, "\0") || str_contains($rawResponse, "\n")) {
                    break;
                }
            }

            $meta = stream_get_meta_data($socket);
            if (!empty($meta['timed_out'])) {
                return MalwareScanResult::error('clamav', 'Quá thời gian chờ phản hồi từ ClamAV.', $this->elapsedMs($started));
            }

            return $this->parseResponse($rawResponse, $started);
        } finally {
            fclose($socket);
        }
    }

    private function parseResponse(string $rawResponse, float $started): MalwareScanResult
    {
        $response = trim($rawResponse, " \t\r\n\0");
        $duration = $this->elapsedMs($started);

        if ($response === '') {
            return MalwareScanResult::error('clamav', 'ClamAV trả về phản hồi rỗng.', $duration);
        }

        if (preg_match('/^stream:\s*OK$/i', $response) === 1) {
            return MalwareScanResult::clean('clamav', $duration);
        }

        if (preg_match('/^stream:\s*(.+?)\s+FOUND$/i', $response, $matches) === 1) {
            return MalwareScanResult::infected('clamav', trim($matches[1]), $duration);
        }

        return MalwareScanResult::error('clamav', "Phản hồi lỗi từ ClamAV: {$response}", $duration);
    }

    /**
     * @param  resource  $socket
     */
    private function writeAll($socket, string $data): bool
    {
        $total = strlen($data);
        $written = 0;

        while ($written < $total) {
            $bytes = @fwrite($socket, substr($data, $written));
            if ($bytes === false || $bytes === 0) {
                return false;
            }
            $written += $bytes;
        }

        return true;
    }

    private function elapsedMs(float $started): float
    {
        return round((microtime(true) - $started) * 1000, 2);
    }
}
