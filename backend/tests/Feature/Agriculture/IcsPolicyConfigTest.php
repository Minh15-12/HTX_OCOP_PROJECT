<?php

namespace Tests\Feature\Agriculture;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Agriculture\Application\Services\IcsPolicyConfigService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Tests\TestCase;

class IcsPolicyConfigTest extends TestCase
{
    public function test_ics_policy_is_isolated_per_cooperative_and_enforces_safety_bounds(): void
    {
        $coop1 = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-POL-01',
            'legal_name' => 'HTX Chính Sách 1',
            'status' => 'ACTIVE',
        ]);
        $coop2 = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-POL-02',
            'legal_name' => 'HTX Chính Sách 2',
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['code' => 'HTX_OWNER'],
            ['id' => (string) Str::uuid(), 'name' => 'HTX Owner']
        );
        foreach (['COOPERATIVE.READ', 'COOPERATIVE.UPDATE'] as $permCode) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $permCode],
                ['id' => (string) Str::uuid(), 'name' => $permCode, 'module' => 'Cooperative']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $owner1 = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'owner_pol_1_'.Str::random(4),
            'email' => Str::random(6).'@pol1.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Chủ HTX 1',
            'cooperative_id' => $coop1->id,
            'status' => 'ACTIVE',
        ]);
        $owner1->roles()->attach($role->id);

        // 1. Update within safe bounds on Coop 1
        $res = $this->actingAs($owner1, 'sanctum')
            ->putJson('/api/v1/system-settings', [
                'ics_policy' => [
                    'gps_tolerance_meters' => 80,
                    'backdate_grace_hours' => 36,
                    'biocontrol_protection_days' => 14,
                    'force_spraying_yellow_lane' => false,
                ],
            ]);

        $res->assertStatus(200);
        $res->assertJsonPath('data.ics_policy.gps_tolerance_meters', 80);
        $res->assertJsonPath('data.ics_policy.backdate_grace_hours', 36);
        $res->assertJsonPath('data.ics_policy.force_spraying_yellow_lane', false);

        // 2. Verify Coop 2 remains at defaults (Tenant Isolation)
        $service = app(IcsPolicyConfigService::class);
        $coop2Config = $service->getForCooperative($coop2->id);
        $this->assertSame(50, $coop2Config->gpsToleranceMeters);
        $this->assertSame(48, $coop2Config->backdateGraceHours);
        $this->assertTrue($coop2Config->forceSprayingYellowLane);

        // 3. Reject out-of-bounds parameter
        $badRes = $this->actingAs($owner1, 'sanctum')
            ->putJson('/api/v1/system-settings', [
                'ics_policy' => [
                    'gps_tolerance_meters' => 9999,
                ],
            ]);
        $badRes->assertStatus(422);

        // 4. Reject attempting to disable locked legal/system invariants
        $disableInvariantRes = $this->actingAs($owner1, 'sanctum')
            ->putJson('/api/v1/system-settings', [
                'ics_policy' => [
                    'banned_pesticide_check' => false,
                ],
            ]);
        $disableInvariantRes->assertStatus(422);

        // 5. P2: ICS policy audit history shows exact changes for Coop 1 and isolates Coop 2
        $owner2 = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'owner_pol_2_'.Str::random(4),
            'email' => Str::random(6).'@pol2.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Chủ HTX 2',
            'cooperative_id' => $coop2->id,
            'status' => 'ACTIVE',
        ]);
        $owner2->roles()->attach($role->id);

        $history1 = $this->actingAs($owner1, 'sanctum')
            ->getJson('/api/v1/agriculture/ics-policy/history')
            ->assertStatus(200);
        $this->assertGreaterThanOrEqual(1, count($history1->json('data')));
        $firstChanges = collect($history1->json('data.0.changes'))->keyBy('field');
        $this->assertSame(50, $firstChanges->get('gps_tolerance_meters')['before'] ?? null);
        $this->assertSame(80, $firstChanges->get('gps_tolerance_meters')['after'] ?? null);
        $this->assertNotEmpty($history1->json('data.0.current_hash'));

        // Coop 2 must NOT see Coop 1's ICS policy audit history (Tenant Isolation)
        $history2 = $this->actingAs($owner2, 'sanctum')
            ->getJson('/api/v1/agriculture/ics-policy/history')
            ->assertStatus(200);
        $this->assertCount(0, $history2->json('data'));
    }
}
