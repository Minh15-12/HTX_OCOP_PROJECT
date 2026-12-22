<?php

namespace Database\Seeders\Support;

use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Modules\Agriculture\Application\Services\FarmingLogAttachmentService;
use Modules\Agriculture\Infrastructure\Persistence\Models\FarmPlotModel;

/**
 * Provides realistic agricultural asset loading, JPEG APP1 EXIF injection,
 * near-duplicate dHash variant synthesis, and GeoJSON polygon-aligned GPS points
 * for the ICS post-inspection demo dataset.
 */
class IcsDemoMediaAndGeoHelper
{
    /**
     * Load a curated JPEG field evidence asset, optionally transform it into a subtle
     * near-duplicate (dHash Hamming <= 5, distinct SHA-256) OR a distinct sub-crop/flip
     * (dHash Hamming > 15) for unrelated logs, and embed EXIF DateTimeOriginal.
     */
    public static function buildEvidenceDataUrl(
        string $assetFile,
        ?Carbon $exifCapturedAt = null,
        string $cameraMake = 'Samsung',
        string $cameraModel = 'Galaxy A54 5G',
        bool $makeNearDuplicateVariant = false,
        ?int $distinctCropVariant = null
    ): string {
        $path = database_path('seeders/assets/ics-demo/'.$assetFile);
        $binary = is_file($path) ? (string) file_get_contents($path) : self::fallbackTexturedJpegBinary($assetFile);

        if ($distinctCropVariant !== null) {
            $binary = self::createDistinctCropJpegBinary($binary, $distinctCropVariant);
        } elseif ($makeNearDuplicateVariant) {
            $binary = self::createNearDuplicateJpegBinary($binary);
        }

        if ($exifCapturedAt !== null) {
            $binary = self::injectJpegExif($binary, $exifCapturedAt, $cameraMake, $cameraModel);
        }

        return 'data:image/jpeg;base64,'.base64_encode($binary);
    }

    /**
     * Map any VietGAP farming activity type (and Vietnamese description hints)
     * to the closest realistic greenhouse photo asset.
     */
    public static function resolveAssetForActivity(string $activityType, string $description = ''): string
    {
        $type = strtoupper(trim($activityType));
        $desc = mb_strtolower($description);

        if (str_contains($desc, 'brix') || str_contains($desc, 'độ ngọt') || str_contains($desc, 'khúc xạ') || str_contains($desc, 'quang trắc')) {
            return '11_brix_refractometer_check.jpg';
        }
        if (str_contains($desc, 'bẫy dính') || str_contains($desc, '5 điểm') || str_contains($desc, 'mật độ')) {
            return '02_ipm_sticky_traps.jpg';
        }
        if (str_contains($desc, 'orius') || str_contains($desc, 'swirskii') || str_contains($desc, 'thiên địch')) {
            return '04_biocontrol_orius_leaf.jpg';
        }
        if (str_contains($desc, 'metarhizium') || str_contains($desc, 'trichoderma') || str_contains($desc, 'bao bì') || str_contains($desc, 'mua ngoài')) {
            return '06_external_pesticide_packaging.jpg';
        }

        return match ($type) {
            'LAND_PREPARATION', 'SOIL_TILLAGE', 'SUBSTRATE_MIXING' => '09_land_prep_cocopeat.jpg',
            'PLANTING' => '10_seedling_planting_palermo.jpg',
            'MONITORING' => '11_brix_refractometer_check.jpg',
            'HARVEST' => '07_harvest_crates_palermo.jpg',
            'FERTILIZATION', 'FERTILIZING', 'IRRIGATION', 'WATERING' => '03_drip_fertigation_ec_meter.jpg',
            'IPM_SCOUTING' => '02_ipm_sticky_traps.jpg',
            'BIOCONTROL' => '04_biocontrol_orius_leaf.jpg',
            'SPRAYING', 'PEST_CONTROL', 'PHUN_THUOC' => '05_spraying_backpack_tankmix.jpg',
            default => '01_greenhouse_pruning.jpg',
        };
    }

    /**
     * Attach a realistic activity-matched JPEG image with matching EXIF date to a farming log,
     * storing it cleanly on MinIO/local disk without triggering false dHash collisions.
     */
    public static function attachRealisticEvidenceForExistingLog(
        string $logId,
        string $coopId,
        string $activityType,
        string $description = '',
        mixed $activityDate = null,
        int $variantSeed = 101
    ): void {
        $asset = self::resolveAssetForActivity($activityType, $description);
        $capturedAt = $activityDate
            ? Carbon::parse($activityDate)->setTime(9 + ($variantSeed % 7), ($variantSeed * 13) % 55)
            : now()->subDays(2)->setTime(9, 15);

        $dataUrl = self::buildEvidenceDataUrl(
            assetFile: $asset,
            exifCapturedAt: $capturedAt,
            distinctCropVariant: $variantSeed
        );

        DB::table('farming_log_attachments')->where('farming_log_id', $logId)->delete();

        $service = app(FarmingLogAttachmentService::class);
        $stored = $service->processAndStore(
            logId: $logId,
            cooperativeId: $coopId,
            rawReferences: [$dataUrl],
            defaultRole: 'FIELD_EVIDENCE',
            phashHammingThreshold: -1
        );

        $paths = array_values(array_filter(array_map(
            static fn (array $r) => $r['storage_path'] ?? null,
            $stored['records'] ?? []
        )));

        if (!empty($paths)) {
            DB::table('farming_logs')->where('id', $logId)->update([
                'attachment_reference' => json_encode($paths),
            ]);
        }
    }

    /**
     * Create a visually authentic sub-region / flipped crop of an asset photo so multiple logs
     * can reuse a field scene without triggering SHA-256 or dHash duplicate false positives.
     */
    public static function createDistinctCropJpegBinary(string $jpegBinary, int $variantSeed): string
    {
        if (!function_exists('imagecreatefromstring')) {
            return $jpegBinary.'#v'.$variantSeed;
        }

        $src = @imagecreatefromstring($jpegBinary);
        if (!$src) {
            return $jpegBinary;
        }

        if (($variantSeed % 2) === 1 && function_exists('imageflip')) {
            @imageflip($src, IMG_FLIP_HORIZONTAL);
        }

        $w = imagesx($src);
        $h = imagesy($src);
        $cropW = max(64, (int) round($w * 0.62));
        $cropH = max(48, (int) round($h * 0.62));
        $maxX = max(1, $w - $cropW);
        $maxY = max(1, $h - $cropH);
        $offsetX = ($variantSeed * 73) % $maxX;
        $offsetY = ($variantSeed * 41) % $maxY;

        $out = imagecreatetruecolor(640, 480);
        imagecopyresampled($out, $src, 0, 0, $offsetX, $offsetY, 640, 480, $cropW, $cropH);

        ob_start();
        imagejpeg($out, null, 82);
        $result = (string) ob_get_clean();

        imagedestroy($src);
        imagedestroy($out);

        return $result !== '' ? $result : $jpegBinary;
    }

    /**
     * Produce a cropped + brightness-nudged JPEG so SHA-256 differs completely while
     * perceptual dHash stays closely matched (simulating Zalo re-compression / re-crop).
     */
    public static function createNearDuplicateJpegBinary(string $jpegBinary): string
    {
        if (!function_exists('imagecreatefromstring')) {
            return $jpegBinary.' ';
        }

        $src = @imagecreatefromstring($jpegBinary);
        if (!$src) {
            return $jpegBinary;
        }

        $w = imagesx($src);
        $h = imagesy($src);
        $marginX = max(1, (int) round($w * 0.004));
        $marginY = max(1, (int) round($h * 0.004));
        $cropW = max(32, $w - ($marginX * 2));
        $cropH = max(32, $h - ($marginY * 2));

        $out = imagecreatetruecolor($w, $h);
        imagecopyresampled($out, $src, 0, 0, $marginX, $marginY, $w, $h, $cropW, $cropH);
        if (function_exists('imagefilter')) {
            @imagefilter($out, IMG_FILTER_BRIGHTNESS, 5);
        }

        ob_start();
        imagejpeg($out, null, 76);
        $result = (string) ob_get_clean();

        imagedestroy($src);
        imagedestroy($out);

        return $result !== '' ? $result : $jpegBinary;
    }

    /**
     * Inject a standard Little-Endian TIFF APP1 EXIF header right after the JPEG SOI marker
     * so PHP exif_read_data() extracts DateTimeOriginal, Make, and Model reliably.
     */
    public static function injectJpegExif(
        string $jpegBinary,
        Carbon $capturedAt,
        string $make = 'Samsung',
        string $model = 'Galaxy A54 5G'
    ): string {
        if (strlen($jpegBinary) < 4 || substr($jpegBinary, 0, 2) !== "\xFF\xD8") {
            return $jpegBinary;
        }

        $dtStr = $capturedAt->copy()->setTimezone('Asia/Ho_Chi_Minh')->format('Y:m:d H:i:s')."\x00";
        $makeStr = trim($make)."\x00";
        $modelStr = trim($model)."\x00";

        // TIFF header (8 bytes): Little-Endian 'II', magic 42, IFD0 offset = 8
        $tiffHeader = "II\x2A\x00".pack('V', 8);

        // IFD0 has 4 entries: Make (0x010F), Model (0x0110), DateTime (0x0132), ExifIFD (0x8769)
        $ifd0Count = 4;
        $ifd0Size = 2 + ($ifd0Count * 12) + 4;
        $exifIfdOffset = 8 + $ifd0Size;

        // ExifIFD has 2 entries: DateTimeOriginal (0x9003), DateTimeDigitized (0x9004)
        $exifIfdCount = 2;
        $exifIfdSize = 2 + ($exifIfdCount * 12) + 4;
        $dataOffset = $exifIfdOffset + $exifIfdSize;

        $makeOffset = $dataOffset;
        $modelOffset = $makeOffset + strlen($makeStr);
        $dtOffset = $modelOffset + strlen($modelStr);
        $dtOrigOffset = $dtOffset + strlen($dtStr);
        $dtDigOffset = $dtOrigOffset + strlen($dtStr);

        // Helper for 12-byte IFD entry: tag(v), type=2 ASCII or 4 LONG(v), count(V), value/offset(V)
        $ifd0 = pack('v', $ifd0Count)
            .pack('vvVV', 0x010F, 2, strlen($makeStr), $makeOffset)
            .pack('vvVV', 0x0110, 2, strlen($modelStr), $modelOffset)
            .pack('vvVV', 0x0132, 2, strlen($dtStr), $dtOffset)
            .pack('vvVV', 0x8769, 4, 1, $exifIfdOffset)
            .pack('V', 0);

        $exifIfd = pack('v', $exifIfdCount)
            .pack('vvVV', 0x9003, 2, strlen($dtStr), $dtOrigOffset)
            .pack('vvVV', 0x9004, 2, strlen($dtStr), $dtDigOffset)
            .pack('V', 0);

        $tiffPayload = $tiffHeader.$ifd0.$exifIfd.$makeStr.$modelStr.$dtStr.$dtStr.$dtStr;
        $app1Body = "Exif\x00\x00".$tiffPayload;
        $app1Segment = "\xFF\xE1".pack('n', strlen($app1Body) + 2).$app1Body;

        // Strip any existing APP1 segments immediately following SOI before inserting ours
        $rest = substr($jpegBinary, 2);
        while (strlen($rest) >= 4 && substr($rest, 0, 2) === "\xFF\xE1") {
            $segLen = unpack('n', substr($rest, 2, 2))[1] ?? 0;
            if ($segLen < 2) {
                break;
            }
            $rest = substr($rest, 2 + $segLen);
        }

        return "\xFF\xD8".$app1Segment.$rest;
    }

    /**
     * Derive GPS coordinates directly from a plot's real GeoJSON polygon so Leaflet geofencing
     * and server edge-distance metrics stay visually and mathematically consistent.
     *
     * @return array{lat: float, lng: float, distance_m: float|null}
     */
    public static function resolvePlotCoordinate(
        FarmPlotModel $plot,
        string $zone = 'INSIDE',
        float $offsetMeters = 4.0
    ): array {
        $ring = self::extractOuterRing($plot->geometry_geojson);
        if (empty($ring)) {
            return [
                'lat' => 11.951800,
                'lng' => 108.473100,
                'distance_m' => null,
            ];
        }

        $sumLng = 0.0;
        $sumLat = 0.0;
        $maxLat = -90.0;
        $latAtMaxLatLng = 0.0;
        foreach ($ring as $pt) {
            $lng = (float) $pt[0];
            $lat = (float) $pt[1];
            $sumLng += $lng;
            $sumLat += $lat;
            if ($lat > $maxLat) {
                $maxLat = $lat;
                $latAtMaxLatLng = $lng;
            }
        }

        $count = count($ring);
        $centerLat = $sumLat / $count;
        $centerLng = $sumLng / $count;

        if ($zone === 'INSIDE') {
            return [
                'lat' => round($centerLat, 6),
                'lng' => round($centerLng, 6),
                'distance_m' => round($offsetMeters, 1),
            ];
        }

        // Shift due north past the northernmost polygon vertex by $offsetMeters
        $dLat = $offsetMeters / 111320.0;

        return [
            'lat' => round($maxLat + $dLat, 6),
            'lng' => round($latAtMaxLatLng, 6),
            'distance_m' => round($offsetMeters, 1),
        ];
    }

    /**
     * @return array<int, array{0: float, 1: float}>
     */
    private static function extractOuterRing(mixed $geojson): array
    {
        if (is_string($geojson)) {
            $geojson = json_decode($geojson, true);
        }
        if (!is_array($geojson)) {
            return [];
        }

        $coords = $geojson['geometry']['coordinates'][0]
            ?? $geojson['coordinates'][0]
            ?? [];

        if (!is_array($coords)) {
            return [];
        }

        return array_values(array_filter(
            $coords,
            static fn ($pt) => is_array($pt) && count($pt) >= 2 && is_numeric($pt[0]) && is_numeric($pt[1])
        ));
    }

    private static function fallbackTexturedJpegBinary(string $seed): string
    {
        $im = imagecreatetruecolor(640, 480);
        $hash = crc32($seed);
        $baseR = 30 + ($hash & 63);
        $baseG = 95 + (($hash >> 6) & 63);
        $baseB = 45 + (($hash >> 12) & 63);
        for ($y = 0; $y < 480; $y += 8) {
            for ($x = 0; $x < 640; $x += 8) {
                $delta = (($x * 3 + $y * 5 + $hash) % 35) - 17;
                $c = imagecolorallocate(
                    $im,
                    max(0, min(255, $baseR + $delta)),
                    max(0, min(255, $baseG + $delta)),
                    max(0, min(255, $baseB + $delta))
                );
                imagefilledrectangle($im, $x, $y, $x + 7, $y + 7, $c);
            }
        }
        ob_start();
        imagejpeg($im, null, 82);
        $bytes = (string) ob_get_clean();
        imagedestroy($im);

        return $bytes;
    }
}
