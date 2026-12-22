<?php

namespace Tests\Feature;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use App\Shared\Domain\Exceptions\DomainException;
use Modules\Ocop\Dossier\Application\Services\OcopApplicationService;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Report\Application\Services\DashboardReportService;
use Modules\Report\Application\Services\OcopDocumentService;
use Tests\TestCase;

class OcopDynamicCriteriaBackendTest extends TestCase
{
    private function createAuthUser(string $roleName = 'CRITERIA_ADMIN', bool $manage = true): array
    {
        $cooperative = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_TEST_'.Str::random(4),
            'legal_name' => 'Hợp tác xã Test',
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['name' => $roleName],
            ['id' => (string) Str::uuid(), 'code' => $roleName, 'display_name' => $roleName, 'description' => $roleName]
        );

        $permCodes = ['OCOP_CRITERIA.READ'];
        if ($manage) {
            $permCodes[] = 'OCOP_CRITERIA.MANAGE';
        }
        $permIds = [];
        foreach ($permCodes as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'OCOP']
            );
            $permIds[] = $perm->id;
        }
        $role->permissions()->syncWithoutDetaching($permIds);

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'user_'.Str::random(4),
            'email' => 'user_'.Str::random(4).'@ocop.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Test User',
            'cooperative_id' => $cooperative->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);
        $token = $user->createToken('test_token')->plainTextToken;

        return [
            'cooperative_id' => $cooperative->id,
            'headers' => [
                'Authorization' => "Bearer {$token}",
                'Accept' => 'application/json',
            ],
        ];
    }

    private function seedVersion(string $status, array $scores = [45, 20, 35, 0]): CriteriaVersionModel
    {
        $version = CriteriaVersionModel::create(['id' => (string) Str::uuid(), 'version_code' => 'V_'.Str::random(6), 'name' => 'Bản thử', 'effective_from' => '2026-01-01', 'status' => $status]);
        foreach ($scores as $i => $max) {
            $n = $i + 1;
            $group = CriteriaGroupModel::create(['id' => (string) Str::uuid(), 'criteria_version_id' => $version->id, 'code' => "G{$n}", 'name' => "Nhóm số {$n}", 'display_order' => $n]);
            $criterion = CriterionModel::create(['id' => (string) Str::uuid(), 'criteria_group_id' => $group->id, 'code' => "C{$n}", 'name' => "Tiêu chí {$n}", 'max_score' => $max, 'display_order' => 1]);
            IndicatorModel::create(['id' => (string) Str::uuid(), 'criterion_id' => $criterion->id, 'code' => "I{$n}", 'name' => "Chỉ tiêu {$n}", 'max_score' => $max, 'display_order' => 1]);
        }

        return $version->load('groups.criteria.indicators');
    }

    private function makeApplication(string $cooperativeId, CriteriaVersionModel $version): OcopApplicationModel
    {
        $product = ProductModel::create(['id' => (string) Str::uuid(), 'cooperative_id' => $cooperativeId, 'product_code' => 'P_'.Str::random(5), 'product_name' => 'Sản phẩm thử', 'category' => 'FRESH', 'status' => 'ACTIVE']);

        return OcopApplicationModel::create(['id' => (string) Str::uuid(), 'application_number' => 'HS_'.Str::random(6), 'cooperative_id' => $cooperativeId, 'product_id' => $product->id, 'criteria_version_id' => $version->id, 'target_star' => 4, 'status' => 'DRAFT']);
    }

    public function test_readiness_and_form02_follow_the_version_tree(): void
    {
        $auth = $this->createAuthUser();
        $app = $this->makeApplication($auth['cooperative_id'], $this->seedVersion('PUBLISHED'));

        $result = app(OcopReadinessService::class)->evaluate($app);
        $this->assertSame(['G1', 'G2', 'G3', 'G4'], array_keys($result['self_assessment']['group_scores']));

        $html = app(OcopDocumentService::class)->buildForm02HtmlContent($app->fresh());
        $this->assertStringContainsString('Tiêu chí 4', $html);
        $this->assertStringContainsString('(100 ĐIỂM)', $html);
        $this->assertStringNotContainsString('TC-A.1.1', $html);
    }

    public function test_radar_uses_real_groups_and_maximums(): void
    {
        $this->seedVersion('PUBLISHED', [45, 20, 35]);

        $radar = app(DashboardReportService::class)->getOcopAnalyticsSummary();
        $pillars = collect($radar)->first(fn ($v) => is_array($v) && isset($v[0]['maxScore']));

        $this->assertSame([45.0, 20.0, 35.0], array_map('floatval', array_column($pillars, 'maxScore')));
    }

    public function test_cannot_create_application_for_draft_or_archived_version(): void
    {
        app(\Modules\Cooperative\Application\Services\TenantContext::class)->setCooperativeId($this->createAuthUser()['cooperative_id']);
        $coopId = app(\Modules\Cooperative\Application\Services\TenantContext::class)->getCooperativeId();
        $product = ProductModel::create(['id' => (string) Str::uuid(), 'cooperative_id' => $coopId, 'product_code' => 'P_BLOCK', 'product_name' => 'Sản phẩm thử', 'category' => 'FRESH', 'status' => 'ACTIVE']);

        foreach (['DRAFT', 'ARCHIVED'] as $status) {
            $version = $this->seedVersion($status);
            try {
                app(OcopApplicationService::class)->createApplication(\Modules\Ocop\Dossier\Application\DTOs\CreateOcopApplicationDTO::fromArray([
                    'product_id' => $product->id, 'criteria_version_id' => $version->id, 'cooperative_id' => $coopId, 'target_star' => 3,
                ]));
                $this->fail("Đáng lẽ phải chặn phiên bản {$status}");
            } catch (DomainException $e) {
                $this->assertSame('CRITERIA_VERSION_NOT_PUBLISHED', $e->getErrorCode());
            }
        }
    }

    public function test_scoring_options_are_saved_validated_and_cloned(): void
    {
        $auth = $this->createAuthUser();
        $version = $this->seedVersion('DRAFT');
        $indicator = $version->groups->first()->criteria->first()->indicators->first();
        $url = "/api/v1/ocop/indicators/{$indicator->id}";
        $options = [['score' => 45, 'label' => 'Đạt'], ['score' => 10, 'label' => 'Một phần']];

        $this->withHeaders($auth['headers'])->patchJson($url, ['scoring_options' => $options])->assertOk()->assertJsonPath('data.scoring_options.1.label', 'Một phần');
        $this->withHeaders($auth['headers'])->patchJson($url, ['max_score' => 20])->assertStatus(400);

        $clone = $this->withHeaders($auth['headers'])->postJson("/api/v1/ocop/criteria-versions/{$version->id}/clone", ['version_code' => 'CLONE_1', 'name' => 'Sao'])->assertSuccessful();
        $this->assertSame(2, IndicatorModel::whereNotNull('scoring_options')->count(), $clone->getContent());

        $this->withHeaders($auth['headers'])->patchJson($url, ['scoring_options' => null])->assertOk()->assertJsonPath('data.scoring_options', null);
    }
}
