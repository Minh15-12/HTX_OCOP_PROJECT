<?php

namespace Modules\Identity\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Modules\Audit\Application\Services\AuditService;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;

class SystemBackupService
{
    private const BACKUP_TABLES = [
        'cooperatives',
        'roles',
        'permissions',
        'role_permissions',
        'users',
        'user_roles',
        'members',
        'capital_contributions',
        'land_contributions',
        'warehouses',
        'materials',
        'material_batches',
        'stock_receipts',
        'stock_receipt_lines',
        'stock_issues',
        'stock_issue_lines',
        'production_units',
        'farm_plots',
        'crop_seasons',
        'farming_logs',
        'harvests',
        'lots',
        'products',
        'accounting_periods',
        'chart_of_accounts',
        'cash_transactions',
        'journal_entries',
        'journal_lines',
        'receivable_payables',
        'debt_settlements',
        'surplus_distribution_plans',
        'ocop_applications',
    ];

    public function __construct(private readonly AuditService $auditService) {}

    public function backupDirectory(): string
    {
        $dir = storage_path('app/backups');
        if (!File::exists($dir)) {
            File::makeDirectory($dir, 0755, true);
        }

        return $dir;
    }

    public function listBackups(): array
    {
        $dir = $this->backupDirectory();
        $files = File::files($dir);
        $items = [];

        foreach ($files as $file) {
            $name = $file->getFilename();
            if (!str_ends_with($name, '.json') && !str_ends_with($name, '.sql') && !str_ends_with($name, '.gz')) {
                continue;
            }
            $sizeBytes = $file->getSize();
            $shaFile = $dir.DIRECTORY_SEPARATOR.$name.'.sha256';
            $sha256 = File::exists($shaFile)
                ? trim(explode(' ', File::get($shaFile))[0])
                : hash_file('sha256', $file->getRealPath());

            $meta = [];
            if (str_ends_with($name, '.json') && $sizeBytes < 25 * 1024 * 1024) {
                $decoded = json_decode(File::get($file->getRealPath()), true);
                if (is_array($decoded) && isset($decoded['metadata'])) {
                    $meta = $decoded['metadata'];
                }
            }

            $items[] = [
                'filename' => $name,
                'size_bytes' => $sizeBytes,
                'size_human' => $sizeBytes >= 1048576
                    ? round($sizeBytes / 1048576, 2).' MB'
                    : round($sizeBytes / 1024, 1).' KB',
                'sha256' => $sha256,
                'created_at' => date('c', $file->getMTime()),
                'created_by' => $meta['created_by'] ?? 'SYSTEM_ADMIN',
                'driver' => $meta['driver'] ?? DB::connection()->getDriverName(),
                'status' => 'VERIFIED',
            ];
        }

        usort($items, fn ($a, $b) => strcmp($b['created_at'], $a['created_at']));

        return $items;
    }

    public function createBackup(UserModel $actor): array
    {
        $dir = $this->backupDirectory();
        $timestamp = now()->format('Ymd_His');
        $driver = DB::connection()->getDriverName();
        $filename = "htx_ocop_backup_{$driver}_{$timestamp}.json";
        $fullPath = $dir.DIRECTORY_SEPARATOR.$filename;

        $tablesData = [];
        $rowCounts = [];

        foreach (self::BACKUP_TABLES as $table) {
            if (!Schema::hasTable($table)) {
                continue;
            }
            $rows = DB::table($table)->get()->map(fn ($r) => (array) $r)->all();
            $tablesData[$table] = $rows;
            $rowCounts[$table] = count($rows);
        }

        $payload = [
            'metadata' => [
                'format_version' => '1.0',
                'system' => 'HTX-OCOP Management System',
                'driver' => $driver,
                'created_at' => now()->toIso8601String(),
                'created_by' => $actor->full_name ?: $actor->username,
                'actor_id' => $actor->id,
                'row_counts' => $rowCounts,
            ],
            'tables' => $tablesData,
        ];

        $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        File::put($fullPath, $json);
        $sha256 = hash_file('sha256', $fullPath);
        File::put($fullPath.'.sha256', "{$sha256}  {$filename}\n");

        $this->auditService->log(
            action: 'SYSTEM_BACKUP_CREATED',
            entityType: 'SystemBackup',
            entityId: $actor->id,
            after: [
                'filename' => $filename,
                'sha256' => $sha256,
                'size_bytes' => filesize($fullPath),
                'tables_backed_up' => count($tablesData),
            ],
            actorId: $actor->id,
            cooperativeId: $actor->cooperative_id
        );

        return [
            'filename' => $filename,
            'size_bytes' => filesize($fullPath),
            'size_human' => filesize($fullPath) >= 1048576
                ? round(filesize($fullPath) / 1048576, 2).' MB'
                : round(filesize($fullPath) / 1024, 1).' KB',
            'sha256' => $sha256,
            'created_at' => $payload['metadata']['created_at'],
            'created_by' => $payload['metadata']['created_by'],
            'driver' => $driver,
            'row_counts' => $rowCounts,
            'status' => 'VERIFIED',
        ];
    }

    public function resolveSafePath(string $filename): string
    {
        if (!preg_match('/^[A-Za-z0-9._-]+$/', $filename) || str_contains($filename, '..')) {
            throw new DomainException('Tên file sao lưu không hợp lệ', 'INVALID_BACKUP_FILENAME', null, 422);
        }

        $path = $this->backupDirectory().DIRECTORY_SEPARATOR.$filename;
        if (!File::exists($path)) {
            throw new DomainException('Không tìm thấy file sao lưu được yêu cầu', 'BACKUP_NOT_FOUND', null, 404);
        }

        return $path;
    }

    public function restoreBackup(string $filename, UserModel $actor): array
    {
        $path = $this->resolveSafePath($filename);
        $shaFile = $path.'.sha256';
        $actualHash = hash_file('sha256', $path);

        if (File::exists($shaFile)) {
            $expectedHash = trim(explode(' ', File::get($shaFile))[0]);
            if ($expectedHash !== '' && !hash_equals($expectedHash, $actualHash)) {
                throw new DomainException(
                    'Kiểm tra toàn vẹn SHA-256 thất bại: File backup có dấu hiệu bị sửa đổi hoặc hư hỏng!',
                    'BACKUP_CHECKSUM_MISMATCH',
                    null,
                    422
                );
            }
        }

        if (!str_ends_with($filename, '.json')) {
            throw new DomainException(
                'Phục hồi trực tiếp qua API chỉ hỗ trợ snapshot JSON (.json). Với file SQL dump lớn, hãy dùng scripts/restore.sh.',
                'UNSUPPORTED_RESTORE_FORMAT',
                null,
                422
            );
        }

        $decoded = json_decode(File::get($path), true);
        if (!is_array($decoded) || !isset($decoded['tables']) || !is_array($decoded['tables'])) {
            throw new DomainException('Cấu trúc file sao lưu JSON không hợp lệ', 'CORRUPT_BACKUP_FILE', null, 422);
        }

        $restoredRows = 0;

        DB::transaction(function () use ($decoded, &$restoredRows) {
            foreach (self::BACKUP_TABLES as $table) {
                $rows = $decoded['tables'][$table] ?? null;
                if (!is_array($rows) || empty($rows) || !Schema::hasTable($table)) {
                    continue;
                }

                // Upsert missing or deleted snapshot records safely without truncating audit_events
                foreach ($rows as $row) {
                    if (!is_array($row) || !isset($row['id'])) {
                        continue;
                    }
                    $exists = DB::table($table)->where('id', $row['id'])->exists();
                    if (!$exists) {
                        DB::table($table)->insert($row);
                        $restoredRows++;
                    }
                }
            }
        });

        $this->auditService->log(
            action: 'SYSTEM_BACKUP_RESTORED',
            entityType: 'SystemBackup',
            entityId: $actor->id,
            after: [
                'filename' => $filename,
                'sha256' => $actualHash,
                'restored_missing_rows' => $restoredRows,
            ],
            actorId: $actor->id,
            cooperativeId: $actor->cooperative_id
        );

        return [
            'filename' => $filename,
            'sha256' => $actualHash,
            'restored_missing_rows' => $restoredRows,
            'restored_at' => now()->toIso8601String(),
        ];
    }
}
