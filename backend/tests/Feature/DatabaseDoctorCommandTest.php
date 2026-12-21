<?php

namespace Tests\Feature;

use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class DatabaseDoctorCommandTest extends TestCase
{
    public function test_db_doctor_passes_when_migrations_permissions_and_member_links_are_synced(): void
    {
        $this->artisan('db:seed', ['--class' => 'SystemReferenceSeeder']);
        $this->artisan('db:seed', ['--class' => 'UserSeeder']);
        $this->artisan('db:seed', ['--class' => 'MemberSeeder']);

        $this->artisan('system:db-doctor')
            ->expectsOutputToContain('SẴN SÀNG VẬN HÀNH')
            ->assertExitCode(0);
    }

    public function test_db_doctor_detects_and_fixes_stale_role_permissions(): void
    {
        $this->artisan('db:seed', ['--class' => 'SystemReferenceSeeder']);
        $this->artisan('db:seed', ['--class' => 'UserSeeder']);
        $this->artisan('db:seed', ['--class' => 'MemberSeeder']);

        // Simulate stale DB permissions (e.g. STOREKEEPER missing MEMBER.READ)
        $storekeeperRole = RoleModel::where('code', 'STOREKEEPER')->firstOrFail();
        $storekeeperRole->permissions()->detach();

        $this->artisan('system:db-doctor')
            ->expectsOutputToContain('STOREKEEPER')
            ->expectsOutputToContain('KHÔNG ĐẠT')
            ->assertExitCode(1);

        // --fix safely resyncs SystemReferenceSeeder without wiping any data
        $this->artisan('system:db-doctor', ['--fix' => true])
            ->expectsOutputToContain('[FIXED]')
            ->expectsOutputToContain('SẴN SÀNG VẬN HÀNH')
            ->assertExitCode(0);
    }

    public function test_db_doctor_detects_and_restores_roleless_default_users(): void
    {
        $this->artisan('db:seed', ['--class' => 'SystemReferenceSeeder']);
        $this->artisan('db:seed', ['--class' => 'UserSeeder']);
        $this->artisan('db:seed', ['--class' => 'MemberSeeder']);

        $director = UserModel::where('username', 'giamdoc01')->firstOrFail();
        $director->roles()->detach();

        $this->artisan('system:db-doctor')
            ->expectsOutputToContain('giamdoc01')
            ->expectsOutputToContain('KHÔNG ĐẠT')
            ->assertExitCode(1);

        $this->artisan('system:db-doctor', ['--fix' => true])
            ->expectsOutputToContain('giamdoc01->HTX_DIRECTOR')
            ->expectsOutputToContain('SẴN SÀNG VẬN HÀNH')
            ->assertExitCode(0);

        $this->assertTrue($director->fresh()->roles()->where('code', 'HTX_DIRECTOR')->exists());
    }
}
