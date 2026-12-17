<?php

namespace Tests\Unit\Agriculture;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\FarmingLogAttachmentService;
use Modules\Agriculture\Infrastructure\Persistence\Models\CropSeasonModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmingLogModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\ProductionUnitModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Tests\TestCase;

class FarmingLogAttachmentServiceTest extends TestCase
{
    public function test_it_stores_valid_png_data_url_and_computes_deterministic_sha256_and_detects_duplicates(): void
    {
        Storage::fake('local');
        config(['filesystems.evidence_disk' => 'local']);

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-ATT-01',
            'legal_name' => 'HTX Test Ảnh',
            'status' => 'ACTIVE',
        ]);
        $unit = ProductionUnitModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'unit_code' => 'TO-ATT-01',
            'name' => 'Tổ Test Ảnh',
            'crop' => 'Ớt chuông',
            'area' => 5.0,
            'status' => 'ACTIVE',
        ]);
        $plot = FarmPlotModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'plot_code' => 'NM-ATT-01',
            'area' => 1.0,
            'status' => 'ACTIVE',
        ]);
        $season = CropSeasonModel::create([
            'id' => (string) Str::uuid(),
            'production_unit_id' => $unit->id,
            'name' => 'Vụ Test Ảnh',
            'crop' => 'Ớt chuông',
            'start_date' => now()->subMonth()->toDateString(),
            'expected_end_date' => now()->addMonth()->toDateString(),
            'status' => 'ACTIVE',
        ]);

        $log1 = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->toDateString(),
            'status' => 'SUBMITTED',
        ]);
        $log2 = FarmingLogModel::create([
            'id' => (string) Str::uuid(),
            'crop_season_id' => $season->id,
            'plot_id' => $plot->id,
            'activity_type' => 'SPRAYING',
            'activity_date' => now()->toDateString(),
            'status' => 'SUBMITTED',
        ]);

        $pngBytes = base64_decode(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
        );
        $dataUrl = 'data:image/png;base64,'.base64_encode($pngBytes);

        $service = new FarmingLogAttachmentService;

        // First log -> clean non-duplicate
        $result1 = $service->processAndStore($log1->id, $coop->id, [$dataUrl], 'FIELD_EVIDENCE');
        $this->assertCount(1, $result1['records']);
        $this->assertFalse($result1['has_duplicate_hash']);
        $rec1 = $result1['records'][0];
        $this->assertSame('local', $rec1['storage_disk']);
        $this->assertSame('image/png', $rec1['mime_type']);
        $this->assertSame(hash('sha256', $pngBytes), $rec1['sha256_hash']);
        Storage::disk('local')->assertExists($rec1['storage_path']);

        // Second log in SAME tenant reusing identical photo -> detected as duplicate SHA-256
        $result2 = $service->processAndStore($log2->id, $coop->id, [$dataUrl], 'FIELD_EVIDENCE');
        $this->assertTrue($result2['has_duplicate_hash']);
        $this->assertSame($log1->id, $result2['duplicate_sources'][0]['duplicate_of_log_id']);
    }

    public function test_it_rejects_spoofed_non_image_payload_disguised_as_jpeg(): void
    {
        $service = new FarmingLogAttachmentService;
        $fakePayload = 'data:image/jpeg;base64,'.base64_encode('<?php echo "malicious"; ?>');

        $this->expectException(DomainException::class);
        $service->parseAndValidateDataUrl($fakePayload);
    }
}
