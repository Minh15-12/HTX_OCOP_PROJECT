<?php

require __DIR__ . '/vendor/autoload.php';
$app = require_once __DIR__ . '/bootstrap/app.php';
$kernel = $app->make(Illuminate\Contracts\Console\Kernel::class);
$kernel->bootstrap();

$v = Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel::orderBy('uploaded_at', 'desc')->first();

if (!$v) {
    echo "NO_VERSION_FOUND\n";
    exit(1);
}

echo "=== CHI TIẾT ĐỐI SOÁT MINH CHỨNG MINIO VS POSTGRESQL ===\n";
echo "Evidence ID:      " . $v->evidence_id . "\n";
echo "File Name:        " . $v->file_name . "\n";
echo "File Reference:   " . $v->file_reference . "\n";
echo "File Size (DB):   " . $v->file_size . " bytes\n";
echo "MIME Type:        " . $v->mime_type . "\n";
echo "DB Checksum:      " . $v->checksum . "\n";

$disk = config('filesystems.evidence_disk', 'local');
echo "Config Disk:      " . $disk . "\n";

$exists = Illuminate\Support\Facades\Storage::disk($disk)->exists($v->file_reference);
echo "Physical Exists:  " . ($exists ? "YES (Tệp thực sự tồn tại trong Storage)" : "NO") . "\n";

if ($exists) {
    $content = Illuminate\Support\Facades\Storage::disk($disk)->get($v->file_reference);
    $realSize = strlen($content);
    $realHash = hash('sha256', $content);
    echo "Physical Size:    " . $realSize . " bytes\n";
    echo "Physical Hash:    " . $realHash . "\n";
    echo "Hash Match:       " . ($v->checksum === $realHash ? "100% MATCH (Toàn vẹn hoàn hảo, không bị can thiệp)" : "MISMATCH") . "\n";
}

echo "========================================================\n";
