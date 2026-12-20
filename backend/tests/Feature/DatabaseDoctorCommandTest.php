<?php

namespace Tests\Feature;

use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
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
}
