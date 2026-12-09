<?php

namespace Tests\Unit\Agriculture;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\FarmingLogAttachmentService;
use Tests\TestCase;

class FarmingLogAttachmentServiceTest extends TestCase
{
    public function test_it_stores_valid_png_data_url_and_computes_deterministic_sha256(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local']);

        $pngBytes = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
        );
        $dataUrl = 'data:image/png;base64,'.base64_encode($pngBytes);

        $service = new FarmingLogAttachmentService;
        $coopId = (string) Str::uuid();
        $logId = (string) Str::uuid();

        $result = $service->processAndStore($logId, $coopId, [$dataUrl], 'FIELD_EVIDENCE');

        $this->assertCount(1, $result['records']);
        $rec = $result['records'][0];
        $this->assertSame('local', $rec['storage_disk']);
        $this->assertSame('image/png', $rec['mime_type']);
        $this->assertSame(hash('sha256', $pngBytes), $rec['sha256_hash']);
        Storage::disk('local')->assertExists($rec['storage_path']);
    }

    public function test_it_rejects_spoofed_non_image_payload_disguised_as_jpeg(): void
    {
        $service = new FarmingLogAttachmentService;
        $fakePayload = 'data:image/jpeg;base64,'.base64_encode('<?php echo "malicious"; ?>');

        $this->expectException(DomainException::class);
        $service->parseAndValidateDataUrl($fakePayload);
    }
}
