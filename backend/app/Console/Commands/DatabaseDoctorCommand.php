<?php

namespace App\Console\Commands;

use Database\Seeders\SystemReferenceSeeder;
use Database\Seeders\UserSeeder;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;

class DatabaseDoctorCommand extends Command
{
    protected $signature = 'system:db-doctor
                            {--fix : Tự động chạy các migration đang Pending và đồng bộ SystemReferenceSeeder (tuyệt đối KHÔNG xóa dữ liệu)}';

    protected $description = 'Kiểm tra sức khỏe CSDL HTX-OCOP: pending migrations, lệch role_permissions, xã viên mồ côi user_id, cô lập tenant và kết nối kho tệp MinIO/local.';

    public function handle(): int
    {
        $driver = (string) config('database.default');
        $database = (string) config("database.connections.{$driver}.database");
        $this->info("=== HTX-OCOP DATABASE DOCTOR ({$driver} / {$database}) ===");

        $criticalErrors = 0;
        $warnings = 0;

        // 1. Kiểm tra kết nối CSDL
        try {
            DB::connection()->getPdo();
            $this->line('<fg=green>[OK]</> Kết nối CSDL thành công.');
        } catch (\Throwable $e) {
            $this->error('[FAIL] Không thể kết nối CSDL: '.$e->getMessage());

            return self::FAILURE;
        }

        // 2. Kiểm tra Pending Migrations (lệch schema code vs DB thật)
        $pendingMigrations = $this->detectPendingMigrations();
        if (count($pendingMigrations) > 0) {
            $this->error('[FAIL] Phát hiện '.count($pendingMigrations).' migration CHƯA CHẠY trên CSDL thật:');
            foreach ($pendingMigrations as $m) {
                $this->line("       - {$m}");
            }

            if ($this->option('fix')) {
                $this->info('       -> Đang tự động chạy php artisan migrate --force...');
                Artisan::call('migrate', ['--force' => true]);
                $this->line(trim(Artisan::output()));
                $pendingMigrations = $this->detectPendingMigrations();
                if (count($pendingMigrations) === 0) {
                    $this->line('<fg=green>[FIXED]</> Đã chạy xong toàn bộ migration còn thiếu.');
                } else {
                    $criticalErrors++;
                }
            } else {
                $this->warn('       Gợi ý: chạy `php artisan migrate` hoặc `php artisan system:db-doctor --fix`.');
                $criticalErrors++;
            }
        } else {
            $this->line('<fg=green>[OK]</> Schema đồng bộ — không có migration nào đang Pending.');
        }

        // 3. Kiểm tra lệch ma trận role_permissions so với SystemReferenceSeeder
        $rbacDrift = $this->detectRbacPermissionDrift();
        if (count($rbacDrift) > 0) {
            $this->error('[FAIL] Phát hiện '.count($rbacDrift).' vai trò bị lệch quyền giữa DB và SystemReferenceSeeder:');
            foreach ($rbacDrift as $roleCode => $diff) {
                $parts = [];
                if (!empty($diff['missing'])) {
                    $parts[] = 'thiếu: '.implode(', ', $diff['missing']);
                }
                if (!empty($diff['extra'])) {
                    $parts[] = 'thừa: '.implode(', ', $diff['extra']);
                }
                $this->line("       - {$roleCode} (".implode(' | ', $parts).')');
            }

            if ($this->option('fix')) {
                $this->info('       -> Đang đồng bộ SystemReferenceSeeder (idempotent)...');
                Artisan::call('db:seed', ['--class' => SystemReferenceSeeder::class, '--force' => true]);
                $rbacDrift = $this->detectRbacPermissionDrift();
                if (count($rbacDrift) === 0) {
                    $this->line('<fg=green>[FIXED]</> Ma trận role_permissions đã khớp 100% với SystemReferenceSeeder.');
                } else {
                    $criticalErrors++;
                }
            } else {
                $this->warn('       Gợi ý: chạy `php artisan db:seed --class=SystemReferenceSeeder` hoặc `php artisan system:db-doctor --fix`.');
                $criticalErrors++;
            }
        } else {
            $this->line('<fg=green>[OK]</> Bảng role_permissions khớp 100% với SystemReferenceSeeder.');
        }

        // 3b. Kiểm tra tài khoản ACTIVE bị thiếu vai trò trong bảng user_roles
        if (Schema::hasTable('users') && Schema::hasTable('user_roles') && Schema::hasTable('roles')) {
            $rolelessUsers = DB::table('users')
                ->leftJoin('user_roles', 'user_roles.user_id', '=', 'users.id')
                ->whereNull('user_roles.role_id')
                ->where('users.status', 'ACTIVE')
                ->select('users.id', 'users.username')
                ->orderBy('users.username')
                ->get();

            if ($rolelessUsers->isNotEmpty()) {
                $usernames = $rolelessUsers->pluck('username')->all();
                $this->error('[FAIL] Phát hiện '.$rolelessUsers->count().' tài khoản ACTIVE chưa được gán vai trò (user_roles trống): '.implode(', ', $usernames));

                if ($this->option('fix')) {
                    $canonicalMap = UserSeeder::canonicalDefaultUserRoles();
                    $restored = [];
                    $unmapped = [];

                    foreach ($rolelessUsers as $u) {
                        $expectedRoleCode = $canonicalMap[$u->username] ?? null;
                        if (!$expectedRoleCode) {
                            $unmapped[] = $u->username;
                            continue;
                        }

                        $roleId = DB::table('roles')->where('code', $expectedRoleCode)->value('id');
                        if ($roleId) {
                            DB::table('user_roles')->insertOrIgnore([
                                'user_id' => $u->id,
                                'role_id' => $roleId,
                            ]);
                            $restored[] = "{$u->username}->{$expectedRoleCode}";
                        } else {
                            $unmapped[] = "{$u->username} (thiếu role {$expectedRoleCode})";
                        }
                    }

                    if (!empty($restored)) {
                        $this->line('<fg=green>[FIXED]</> Đã khôi phục vai trò cho: '.implode(', ', $restored));
                    }
                    if (!empty($unmapped)) {
                        $criticalErrors++;
                        $this->error('[FAIL] Các tài khoản chưa có ánh xạ vai trò tự động: '.implode(', ', $unmapped));
                    }
                } else {
                    $this->warn('       Gợi ý: chạy `php artisan system:db-doctor --fix` để khôi phục vai trò cho các tài khoản mặc định.');
                    $criticalErrors++;
                }
            } else {
                $this->line('<fg=green>[OK]</> Tất cả tài khoản ACTIVE đều đã được gán vai trò hợp lệ.');
            }
        }

        // 4. Kiểm tra tài khoản HTX_MEMBER bị mồ côi (chưa gắn members.user_id)
        if (Schema::hasTable('users') && Schema::hasTable('members') && Schema::hasColumn('members', 'user_id')) {
            $unlinkedFarmers = DB::table('users')
                ->join('user_roles', 'user_roles.user_id', '=', 'users.id')
                ->join('roles', 'roles.id', '=', 'user_roles.role_id')
                ->leftJoin('members', 'members.user_id', '=', 'users.id')
                ->where('roles.code', 'HTX_MEMBER')
                ->whereNull('members.id')
                ->pluck('users.username')
                ->all();

            if (count($unlinkedFarmers) > 0) {
                $warnings++;
                $this->warn('[WARN] Tài khoản HTX_MEMBER chưa liên kết hồ sơ xã viên (members.user_id = NULL): '.implode(', ', $unlinkedFarmers));
                $this->line('       Hậu quả: xã viên sẽ không thấy thửa đất được phân công và vật tư đã cấp.');
            } else {
                $this->line('<fg=green>[OK]</> Tất cả tài khoản HTX_MEMBER đều đã liên kết members.user_id.');
            }
        }

        // 5. Kiểm tra cô lập Tenant: không có bản ghi nghiệp vụ trọng yếu thiếu cooperative_id
        $tenantTables = ['members', 'production_units', 'materials', 'warehouses', 'products', 'cash_transactions', 'ocop_applications'];
        $orphanTenantRows = [];
        foreach ($tenantTables as $table) {
            if (Schema::hasTable($table) && Schema::hasColumn($table, 'cooperative_id')) {
                $cnt = DB::table($table)->whereNull('cooperative_id')->count();
                if ($cnt > 0) {
                    $orphanTenantRows[$table] = $cnt;
                }
            }
        }
        if (count($orphanTenantRows) > 0) {
            $criticalErrors++;
            $this->error('[FAIL] Phát hiện bản ghi nghiệp vụ thiếu cooperative_id (vi phạm Tenant Isolation):');
            foreach ($orphanTenantRows as $t => $c) {
                $this->line("       - {$t}: {$c} bản ghi NULL cooperative_id");
            }
        } else {
            $this->line('<fg=green>[OK]</> Không có bản ghi nghiệp vụ trọng yếu bị NULL cooperative_id.');
        }

        // 6. Kiểm tra kho tệp minh chứng (MinIO/S3 + local fallback)
        $evidenceDisk = (string) config('filesystems.evidence_disk', 'local');
        if ($evidenceDisk !== 'local') {
            try {
                Storage::disk($evidenceDisk)->exists('.db-doctor-probe');
                $this->line("<fg=green>[OK]</> Kho tệp minh chứng chính ({$evidenceDisk}) đang sẵn sàng.");
            } catch (\Throwable $e) {
                $warnings++;
                $this->warn("[WARN] Kho tệp chính ({$evidenceDisk}) hiện không kết nối được — hệ thống sẽ dùng local fallback.");
            }
        } else {
            $this->line('<fg=green>[OK]</> Kho tệp minh chứng đang dùng disk local.');
        }

        $this->newLine();
        if ($criticalErrors > 0) {
            $this->error("KẾT QUẢ: KHÔNG ĐẠT ({$criticalErrors} lỗi nghiêm trọng, {$warnings} cảnh báo).");

            return self::FAILURE;
        }

        $this->info("KẾT QUẢ: SẴN SÀNG VẬN HÀNH (0 lỗi nghiêm trọng, {$warnings} cảnh báo).");

        return self::SUCCESS;
    }

    /**
     * @return array<int, string>
     */
    private function detectPendingMigrations(): array
    {
        $migrator = app('migrator');
        $paths = array_merge([$this->laravel->databasePath('migrations')], $migrator->paths());
        $files = $migrator->getMigrationFiles($paths);

        if (!$migrator->repositoryExists()) {
            return array_keys($files);
        }

        $ran = $migrator->getRepository()->getRan();

        return array_values(array_diff(array_keys($files), $ran));
    }

    /**
     * @return array<string, array{missing: array<int, string>, extra: array<int, string>}>
     */
    private function detectRbacPermissionDrift(): array
    {
        if (!Schema::hasTable('roles') || !Schema::hasTable('permissions') || !Schema::hasTable('role_permissions')) {
            return [];
        }

        $canonical = SystemReferenceSeeder::canonicalRolePermissionMap();
        $drift = [];

        foreach ($canonical as $roleCode => $expectedPerms) {
            $roleId = DB::table('roles')->where('code', $roleCode)->value('id');
            if (!$roleId) {
                $drift[$roleCode] = ['missing' => ['ROLE_NOT_FOUND'], 'extra' => []];
                continue;
            }

            $actualPerms = DB::table('role_permissions')
                ->join('permissions', 'permissions.id', '=', 'role_permissions.permission_id')
                ->where('role_permissions.role_id', $roleId)
                ->pluck('permissions.code')
                ->all();

            $missing = array_values(array_diff($expectedPerms, $actualPerms));
            $extra = array_values(array_diff($actualPerms, $expectedPerms));

            if (!empty($missing) || !empty($extra)) {
                $drift[$roleCode] = ['missing' => $missing, 'extra' => $extra];
            }
        }

        return $drift;
    }
}
