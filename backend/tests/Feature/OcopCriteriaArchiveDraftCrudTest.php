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
use Tests\TestCase;

class OcopCriteriaArchiveDraftCrudTest extends TestCase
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

    private function createDraftVersion(array $headers, string $code): string
    {
        $resp = $this->withHeaders($headers)
            ->postJson('/api/v1/ocop/criteria-versions', [
                'version_code' => $code,
                'name' => 'Bản nháp thử',
            ]);
        $resp->assertStatus(201);
        return $resp->json('data.id');
    }

    private function buildTree(array $headers, string $versionId): array
    {
        $groupResp = $this->withHeaders($headers)
            ->postJson("/api/v1/ocop/criteria-versions/{$versionId}/groups", [
                'code' => 'G1',
                'name' => 'Nhóm 1',
                'display_order' => 1,
            ]);
        $groupResp->assertStatus(201);
        $groupId = $groupResp->json('data.id');

        $criterionResp = $this->withHeaders($headers)
            ->postJson("/api/v1/ocop/criteria-groups/{$groupId}/criteria", [
                'code' => 'C1',
                'name' => 'Tiêu chí 1',
                'max_score' => 100.0,
                'mandatory' => true,
            ]);
        $criterionResp->assertStatus(201);
        $criterionId = $criterionResp->json('data.id');

        $indicatorResp = $this->withHeaders($headers)
            ->postJson("/api/v1/ocop/criteria/{$criterionId}/indicators", [
                'code' => 'I1',
                'name' => 'Chỉ tiêu 1',
                'max_score' => 60.0,
            ]);
        $indicatorResp->assertStatus(201);
        $indicatorId = $indicatorResp->json('data.id');

        $indicatorResp2 = $this->withHeaders($headers)
            ->postJson("/api/v1/ocop/criteria/{$criterionId}/indicators", [
                'code' => 'I2',
                'name' => 'Chỉ tiêu 2',
                'max_score' => 40.0,
            ]);
        $indicatorResp2->assertStatus(201);

        return ['groupId' => $groupId, 'criterionId' => $criterionId, 'indicatorId' => $indicatorId, 'indicatorId2' => $indicatorResp2->json('data.id')];
    }

    public function test_archive_published_version_success(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-ARCH-'.Str::random(4));
        $this->buildTree($headers, $versionId);
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/publish")->assertStatus(200);
        $resp = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/archive");
        $resp->assertStatus(200);
        $resp->assertJsonPath('success', true);
        $resp->assertJsonPath('data.status', 'ARCHIVED');
        $this->assertDatabaseHas('criteria_versions', ['id' => $versionId, 'status' => 'ARCHIVED']);
        $this->assertDatabaseHas('audit_events', ['action' => 'CRITERIA_VERSION_ARCHIVED', 'entity_type' => 'CriteriaVersion', 'entity_id' => $versionId]);
    }

    public function test_archive_non_published_version_rejected(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $draftId = $this->createDraftVersion($headers, 'OCOP-ARCHDRAFT-'.Str::random(4));
        $resp = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$draftId}/archive");
        $resp->assertStatus(400);
        $resp->assertJsonPath('error.code', 'CRITERIA_VERSION_CANNOT_ARCHIVE');

        $publishId = $this->createDraftVersion($headers, 'OCOP-ARCHPUB-'.Str::random(4));
        $this->buildTree($headers, $publishId);
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$publishId}/publish")->assertStatus(200);
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$publishId}/archive")->assertStatus(200);
        $resp = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$publishId}/archive");
        $resp->assertStatus(400);
        $resp->assertJsonPath('error.code', 'CRITERIA_VERSION_CANNOT_ARCHIVE');
    }

    public function test_delete_draft_version_success(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-DEL-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);
        $resp = $this->withHeaders($headers)->deleteJson("/api/v1/ocop/criteria-versions/{$versionId}");
        $resp->assertStatus(200);
        $resp->assertJsonPath('success', true);
        $this->assertDatabaseMissing('criteria_versions', ['id' => $versionId]);
        $this->assertDatabaseMissing('criteria_groups', ['id' => $tree['groupId']]);
        $this->assertDatabaseMissing('criteria', ['id' => $tree['criterionId']]);
        $this->assertDatabaseMissing('indicators', ['id' => $tree['indicatorId']]);
        $this->assertDatabaseHas('audit_events', ['action' => 'CRITERIA_VERSION_DELETED', 'entity_type' => 'CriteriaVersion', 'entity_id' => $versionId]);
    }

    public function test_delete_draft_version_with_application_blocked(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-DELAPP-'.Str::random(4));
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $auth['cooperative_id'],
            'product_code' => 'TEST-PRODUCT-'.Str::random(4),
            'product_name' => 'Sản phẩm test',
            'category' => 'Nông sản',
            'status' => 'ACTIVE',
        ]);
        OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $auth['cooperative_id'],
            'product_id' => $product->id,
            'criteria_version_id' => $versionId,
            'application_number' => 'APP-001',
            'status' => 'DRAFT',
        ]);
        $resp = $this->withHeaders($headers)->deleteJson("/api/v1/ocop/criteria-versions/{$versionId}");
        $resp->assertStatus(409);
        $resp->assertJsonPath('error.code', 'CRITERIA_VERSION_HAS_APPLICATIONS');
        $this->assertDatabaseHas('criteria_versions', ['id' => $versionId]);
    }

    public function test_delete_published_version_rejected(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-DELPUB-'.Str::random(4));
        $this->buildTree($headers, $versionId);
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/publish")->assertStatus(200);
        $resp = $this->withHeaders($headers)->deleteJson("/api/v1/ocop/criteria-versions/{$versionId}");
        $resp->assertStatus(400);
        $resp->assertJsonPath('error.code', 'CRITERIA_VERSION_IMMUTABLE');
    }

    public function test_delete_archived_version_rejected(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-DELARC-'.Str::random(4));
        $this->buildTree($headers, $versionId);
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/publish")->assertStatus(200);
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/archive")->assertStatus(200);
        $resp = $this->withHeaders($headers)->deleteJson("/api/v1/ocop/criteria-versions/{$versionId}");
        $resp->assertStatus(400);
        $resp->assertJsonPath('error.code', 'CRITERIA_VERSION_IMMUTABLE');
    }

    public function test_update_group_on_draft_success(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-UPDG-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);
        $resp = $this->withHeaders($headers)->patchJson("/api/v1/ocop/criteria-versions/{$versionId}/groups/{$tree['groupId']}", ['name' => 'Nhóm 1 đã sửa']);
        $resp->assertStatus(200);
        $resp->assertJsonPath('data.name', 'Nhóm 1 đã sửa');
        $this->assertDatabaseHas('audit_events', ['action' => 'CRITERIA_GROUP_UPDATED', 'entity_type' => 'CriteriaGroup', 'entity_id' => $tree['groupId']]);
    }

    public function test_update_group_on_published_returns_immutable(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-UPDGPUB-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/publish")->assertStatus(200);
        $resp = $this->withHeaders($headers)->patchJson("/api/v1/ocop/criteria-versions/{$versionId}/groups/{$tree['groupId']}", ['name' => 'Sửa nhóm']);
        $resp->assertStatus(400);
        $resp->assertJsonPath('error.code', 'CRITERIA_VERSION_IMMUTABLE');
    }

    public function test_delete_group_on_draft_cascades(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-DELG-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);
        $resp = $this->withHeaders($headers)->deleteJson("/api/v1/ocop/criteria-versions/{$versionId}/groups/{$tree['groupId']}");
        $resp->assertStatus(200);
        $resp->assertJsonPath('success', true);
        $this->assertDatabaseMissing('criteria_groups', ['id' => $tree['groupId']]);
        $this->assertDatabaseMissing('criteria', ['id' => $tree['criterionId']]);
        $this->assertDatabaseMissing('indicators', ['id' => $tree['indicatorId']]);
        $this->assertDatabaseHas('audit_events', ['action' => 'CRITERIA_GROUP_DELETED', 'entity_type' => 'CriteriaGroup', 'entity_id' => $tree['groupId']]);
    }

    public function test_delete_criterion_on_draft_cascades_indicators(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-DELC-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);
        $resp = $this->withHeaders($headers)->deleteJson("/api/v1/ocop/criteria-groups/{$tree['groupId']}/criteria/{$tree['criterionId']}");
        $resp->assertStatus(200);
        $resp->assertJsonPath('success', true);
        $this->assertDatabaseMissing('criteria', ['id' => $tree['criterionId']]);
        $this->assertDatabaseMissing('indicators', ['id' => $tree['indicatorId']]);
        $this->assertDatabaseHas('audit_events', ['action' => 'CRITERION_DELETED', 'entity_type' => 'Criterion', 'entity_id' => $tree['criterionId']]);
    }

    public function test_delete_indicator_on_draft_success(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-DELI-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);
        $resp = $this->withHeaders($headers)->deleteJson("/api/v1/ocop/indicators/{$tree['indicatorId']}");
        $resp->assertStatus(200);
        $resp->assertJsonPath('success', true);
        $this->assertDatabaseMissing('indicators', ['id' => $tree['indicatorId']]);
        $this->assertDatabaseHas('audit_events', ['action' => 'INDICATOR_DELETED', 'entity_type' => 'Indicator', 'entity_id' => $tree['indicatorId']]);
    }

    public function test_update_indicator_on_published_returns_immutable(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-UPDIPUB-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/publish")->assertStatus(200);
        $resp = $this->withHeaders($headers)->patchJson("/api/v1/ocop/indicators/{$tree['indicatorId']}", ['name' => 'Sửa chỉ tiêu']);
        $resp->assertStatus(400);
        $resp->assertJsonPath('error.code', 'CRITERIA_VERSION_IMMUTABLE');
    }

    public function test_cannot_modify_group_of_other_version(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-OTHER-'.Str::random(4));
        $otherVersionId = $this->createDraftVersion($headers, 'OCOP-OTHER2-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);
        $resp = $this->withHeaders($headers)->patchJson("/api/v1/ocop/criteria-versions/{$otherVersionId}/groups/{$tree['groupId']}", ['name' => 'Sửa nhóm chéo version']);
        $resp->assertStatus(400);
        $resp->assertJsonPath('error.code', 'CRITERIA_GROUP_NOT_IN_VERSION');
    }

    public function test_user_without_manage_permission_rejected(): void
    {
        $auth = $this->createAuthUser('OCOP_VIEWER', false);
        $headers = $auth['headers'];
        $versionId = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'OCOP-NOPERM-'.Str::random(4),
            'name' => 'Bản nháp không quyền',
            'status' => 'DRAFT',
        ])->id;
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/archive")->assertStatus(403);
        $this->withHeaders($headers)->deleteJson("/api/v1/ocop/criteria-versions/{$versionId}")->assertStatus(403);
    }

    public function test_total_score_returned_on_show(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-TOTAL-'.Str::random(4));
        $this->buildTree($headers, $versionId);
        $resp = $this->withHeaders($headers)->getJson("/api/v1/ocop/criteria-versions/{$versionId}");
        $resp->assertStatus(200);
        $resp->assertJsonPath('data.total_score', 100);
    }

    public function test_new_group_appends_display_order_and_criterion_max_score_syncs_with_indicators(): void
    {
        $auth = $this->createAuthUser();
        $headers = $auth['headers'];
        $versionId = $this->createDraftVersion($headers, 'OCOP-ORDER-'.Str::random(4));
        $tree = $this->buildTree($headers, $versionId);

        // Nhóm mới không truyền display_order phải nằm sau nhóm đã có (display_order = max + 1)
        $g2 = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$versionId}/groups", [
            'code' => 'GD',
            'name' => 'Phần D: Đổi mới sáng tạo',
        ]);
        $g2->assertStatus(201);
        $this->assertGreaterThan(
            CriteriaGroupModel::findOrFail($tree['groupId'])->display_order,
            $g2->json('data.display_order')
        );

        // Hạ điểm chỉ tiêu đầu (60đ -> 50đ, chỉ tiêu còn lại 40đ) -> criterion.max_score tự đồng bộ về 90đ
        $this->withHeaders($headers)
            ->patchJson("/api/v1/ocop/indicators/{$tree['indicatorId']}", ['max_score' => 50])
            ->assertStatus(200);
        $this->assertEquals(90.0, (float) CriterionModel::findOrFail($tree['criterionId'])->max_score);

        // Thêm chỉ tiêu thứ 3 (+10đ) -> criterion.max_score tự đồng bộ lại 100đ
        $ind3 = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria/{$tree['criterionId']}/indicators", [
            'code' => 'TC-A.1.3',
            'name' => 'Chỉ tiêu bổ sung',
            'max_score' => 10,
        ]);
        $ind3->assertStatus(201);
        $this->assertEquals(100.0, (float) CriterionModel::findOrFail($tree['criterionId'])->max_score);
    }
}