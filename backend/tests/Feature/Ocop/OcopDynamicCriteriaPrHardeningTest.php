<?php

namespace Tests\Feature\Ocop;

use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CouncilLevelModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluationSessionModel;
use Modules\Ocop\Evaluation\Infrastructure\Persistence\Models\EvaluatorAssignmentModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class OcopDynamicCriteriaPrHardeningTest extends TestCase
{
    private function createUser(string $coopId, string $roleCode, array $permCodes = []): UserModel
    {
        $role = RoleModel::firstOrCreate(
            ['code' => $roleCode],
            ['id' => (string) Str::uuid(), 'name' => $roleCode, 'display_name' => $roleCode, 'description' => $roleCode]
        );

        if (!empty($permCodes)) {
            $permIds = [];
            foreach ($permCodes as $code) {
                $perm = PermissionModel::firstOrCreate(
                    ['code' => $code],
                    ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'OCOP']
                );
                $permIds[] = $perm->id;
            }
            $role->permissions()->syncWithoutDetaching($permIds);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coopId,
            'username' => strtolower($roleCode).'_'.Str::random(6),
            'email' => strtolower($roleCode).'_'.Str::random(6).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Test '.$roleCode,
            'role' => $roleCode,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    private function createCoop(): CooperativeModel
    {
        return CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-DYN-'.Str::random(5),
            'legal_name' => 'HTX Kiểm thử Bộ tiêu chí động',
            'status' => 'ACTIVE',
        ]);
    }

    public function test_scoring_rules_and_mandatory_conditions_full_crud_rbac_immutability_and_audit(): void
    {
        $coop = $this->createCoop();
        $admin = $this->createUser($coop->id, 'SYSTEM_ADMIN');
        $member = $this->createUser($coop->id, 'HTX_MEMBER', ['OCOP_CRITERIA.READ']);

        $draft = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'DYN-DRAFT-'.Str::random(4),
            'name' => 'Bản nháp kiểm thử Rule',
            'status' => 'DRAFT',
        ]);

        // 1. Unauthorized member gets 403 (NOT 500 middleware crash)
        $this->actingAs($member, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$draft->id}/scoring-rules", [
                'rule_code' => 'RULE-UNAUTH',
                'rule_type' => 'STEP_RATING',
            ])
            ->assertStatus(403);

        // 2. Create, list, update, delete ScoringRule on DRAFT + AuditLog
        $createRule = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$draft->id}/scoring-rules", [
                'rule_code' => 'RULE-CUSTOM-01',
                'rule_type' => 'STEP_RATING',
                'configuration' => [
                    'indicator_code' => 'CUSTOM-1',
                    'steps' => [['score' => 10, 'label' => 'Tối đa'], ['score' => 5, 'label' => 'Trung bình']],
                ],
                'priority' => 1,
            ]);
        $createRule->assertStatus(201);
        $ruleId = $createRule->json('data.id');
        $this->assertDatabaseHas('audit_events', ['action' => 'SCORING_RULE_CREATED', 'entity_id' => $ruleId]);

        $this->actingAs($member, 'sanctum')
            ->getJson("/api/v1/ocop/criteria-versions/{$draft->id}/scoring-rules")
            ->assertStatus(200)
            ->assertJsonCount(1, 'data');

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/ocop/scoring-rules/{$ruleId}", [
                'priority' => 2,
                'configuration' => ['indicator_code' => 'CUSTOM-1', 'steps' => [['score' => 10, 'label' => 'Đạt']]],
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.priority', 2);
        $this->assertDatabaseHas('audit_events', ['action' => 'SCORING_RULE_UPDATED', 'entity_id' => $ruleId]);

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/ocop/scoring-rules/{$ruleId}")
            ->assertStatus(200);
        $this->assertDatabaseMissing('scoring_rules', ['id' => $ruleId]);
        $this->assertDatabaseHas('audit_events', ['action' => 'SCORING_RULE_DELETED', 'entity_id' => $ruleId]);

        // 3. Create, update, delete MandatoryCondition on DRAFT + AuditLog
        $createCond = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$draft->id}/mandatory-conditions", [
                'condition_code' => 'COND-CUSTOM-01',
                'name' => 'Bắt buộc tối thiểu 6đ',
                'configuration' => ['indicator_code' => 'CUSTOM-1', 'min_score' => 6.0],
                'blocking' => true,
            ]);
        $createCond->assertStatus(201);
        $condId = $createCond->json('data.id');
        $this->assertDatabaseHas('audit_events', ['action' => 'MANDATORY_CONDITION_CREATED', 'entity_id' => $condId]);

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/ocop/mandatory-conditions/{$condId}", [
                'name' => 'Bắt buộc tối thiểu 8đ',
                'configuration' => ['indicator_code' => 'CUSTOM-1', 'min_score' => 8.0],
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.name', 'Bắt buộc tối thiểu 8đ');

        // 4. Published version blocks mutations with CRITERIA_VERSION_IMMUTABLE
        $draft->update(['status' => 'PUBLISHED']);
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$draft->id}/scoring-rules", [
                'rule_code' => 'RULE-BLOCKED',
                'rule_type' => 'STEP_RATING',
            ])
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'CRITERIA_VERSION_IMMUTABLE');

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/ocop/mandatory-conditions/{$condId}")
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'CRITERIA_VERSION_IMMUTABLE');
    }

    public function test_clone_preserves_star_thresholds_metric_key_and_required_evidence_tags(): void
    {
        $coop = $this->createCoop();
        $admin = $this->createUser($coop->id, 'SYSTEM_ADMIN');

        $source = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'SRC-META-'.Str::random(4),
            'name' => 'Nguồn có cấu hình động',
            'star_thresholds' => ['2' => 35, '3' => 55, '4' => 75, '5' => 92],
            'status' => 'PUBLISHED',
        ]);
        $group = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $source->id,
            'code' => 'GA',
            'name' => 'Nhóm A',
            'display_order' => 1,
        ]);
        $crit = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $group->id,
            'code' => 'TC-1',
            'name' => 'Tiêu chí 1',
            'max_score' => 100,
            'mandatory' => true,
            'display_order' => 1,
        ]);
        IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $crit->id,
            'code' => 'IND-META-1',
            'metric_key' => 'VIETGAP_CERTIFICATE',
            'name' => 'Chứng nhận VietGAP',
            'max_score' => 100,
            'mandatory' => true,
            'required_evidence_tags' => ['VIETGAP_CERTIFICATE', 'QUALITY_CERTIFICATE'],
            'display_order' => 1,
        ]);

        $res = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$source->id}/clone", [
                'version_code' => 'CLONE-META-'.Str::random(4),
                'name' => 'Bản sao giữ cấu hình động',
            ]);
        $res->assertStatus(201);
        $clonedThresholds = $res->json('data.star_thresholds');
        $this->assertEquals(['2' => 35, '3' => 55, '4' => 75, '5' => 92], $clonedThresholds);
        $res->assertJsonPath('data.total_score', 100);
        $res->assertJsonPath('data.groups.0.criteria.0.indicators.0.metric_key', 'VIETGAP_CERTIFICATE');
        $res->assertJsonPath('data.groups.0.criteria.0.indicators.0.required_evidence_tags.0', 'VIETGAP_CERTIFICATE');
    }

    public function test_draft_tree_crud_archive_delete_lifecycle_and_application_version_guard(): void
    {
        $coop = $this->createCoop();
        $admin = $this->createUser($coop->id, 'SYSTEM_ADMIN');
        $member = $this->createUser($coop->id, 'HTX_MEMBER', ['OCOP_CRITERIA.READ']);

        // Create DRAFT version
        $verRes = $this->actingAs($admin, 'sanctum')
            ->postJson('/api/v1/ocop/criteria-versions', [
                'version_code' => 'LIFE-'.Str::random(4),
                'name' => 'Vòng đời bộ tiêu chí động',
            ])
            ->assertStatus(201);
        $verId = $verRes->json('data.id');

        // Create Group -> Update Group
        $grpRes = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$verId}/groups", [
                'code' => 'GA',
                'name' => 'Nhóm ban đầu',
            ])
            ->assertStatus(201);
        $groupId = $grpRes->json('data.id');

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/ocop/criteria-groups/{$groupId}", [
                'name' => 'Nhóm A đã cập nhật',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.name', 'Nhóm A đã cập nhật');

        // Create Criterion -> Update Criterion
        $critRes = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-groups/{$groupId}/criteria", [
                'code' => 'C-1',
                'name' => 'Tiêu chí 1',
                'max_score' => 100,
            ])
            ->assertStatus(201);
        $critId = $critRes->json('data.id');

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/v1/ocop/criteria/{$critId}", [
                'name' => 'Tiêu chí 1 (đã sửa)',
            ])
            ->assertStatus(200)
            ->assertJsonPath('data.name', 'Tiêu chí 1 (đã sửa)');

        // Create 2 Indicators (60 + 40 = 100) + 1 temp indicator then delete it
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria/{$critId}/indicators", [
                'code' => 'IND-1',
                'name' => 'Chỉ tiêu 1',
                'max_score' => 60,
                'mandatory' => true,
            ])->assertStatus(201);

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria/{$critId}/indicators", [
                'code' => 'IND-2',
                'name' => 'Chỉ tiêu 2',
                'max_score' => 40,
                'mandatory' => false,
            ])->assertStatus(201);

        $tempInd = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria/{$critId}/indicators", [
                'code' => 'IND-TEMP',
                'name' => 'Chỉ tiêu tạm',
                'max_score' => 10,
            ])->assertStatus(201);
        $tempIndId = $tempInd->json('data.id');

        // Detail shows total_score = 110 before delete
        $this->actingAs($admin, 'sanctum')
            ->getJson("/api/v1/ocop/criteria-versions/{$verId}")
            ->assertStatus(200)
            ->assertJsonPath('data.total_score', 110);

        // Delete temp indicator -> total_score = 100
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/ocop/indicators/{$tempIndId}")
            ->assertStatus(200);

        $this->actingAs($admin, 'sanctum')
            ->getJson("/api/v1/ocop/criteria-versions/{$verId}")
            ->assertStatus(200)
            ->assertJsonPath('data.total_score', 100);

        // Publish -> 200 PUBLISHED
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$verId}/publish")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'PUBLISHED');

        // Published version cannot be deleted
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/ocop/criteria-versions/{$verId}")
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'CRITERIA_VERSION_NOT_DELETABLE');

        // Published group/criterion/indicator cannot be modified or deleted
        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/ocop/criteria-groups/{$groupId}")
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'CRITERIA_VERSION_IMMUTABLE');

        // Create an application against PUBLISHED version succeeds
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-'.Str::random(5),
            'product_name' => 'Ớt chuông Test Archive',
            'category' => 'FRESH_PRODUCE',
            'status' => 'ACTIVE',
        ]);

        $appRes = $this->actingAs($admin, 'sanctum')
            ->withHeader('X-Cooperative-ID', $coop->id)
            ->postJson('/api/v1/ocop/applications', [
                'product_id' => $product->id,
                'criteria_version_id' => $verId,
            ])
            ->assertStatus(201);
        $appId = $appRes->json('data.id');

        // Member cannot archive
        $this->actingAs($member, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$verId}/archive")
            ->assertStatus(403);

        // Admin archives PUBLISHED -> ARCHIVED; old application still readable
        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$verId}/archive")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'ARCHIVED');

        $this->assertDatabaseHas('audit_events', ['action' => 'CRITERIA_VERSION_ARCHIVED', 'entity_id' => $verId]);

        $this->actingAs($admin, 'sanctum')
            ->withHeader('X-Cooperative-ID', $coop->id)
            ->getJson("/api/v1/ocop/applications/{$appId}")
            ->assertStatus(200);

        // Creating a NEW application with ARCHIVED version is rejected
        $this->actingAs($admin, 'sanctum')
            ->withHeader('X-Cooperative-ID', $coop->id)
            ->postJson('/api/v1/ocop/applications', [
                'product_id' => $product->id,
                'criteria_version_id' => $verId,
            ])
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'CRITERIA_VERSION_NOT_PUBLISHED');

        // Clone ARCHIVED version -> DRAFT, delete DRAFT cleanly
        $cloneRes = $this->actingAs($admin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$verId}/clone", [
                'version_code' => 'DRAFT-DEL-'.Str::random(4),
                'name' => 'Bản nháp sẽ xóa',
            ])
            ->assertStatus(201);
        $draftId = $cloneRes->json('data.id');

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/v1/ocop/criteria-versions/{$draftId}")
            ->assertStatus(200);

        $this->assertDatabaseMissing('criteria_versions', ['id' => $draftId]);
        $this->assertDatabaseHas('audit_events', ['action' => 'CRITERIA_VERSION_DELETED', 'entity_id' => $draftId]);
    }

    public function test_evaluator_score_rejects_out_of_range_instead_of_silently_clamping(): void
    {
        $coop = $this->createCoop();
        $evaluator = $this->createUser($coop->id, 'EVALUATOR', ['OCOP_EVALUATION.SCORE', 'OCOP_EVALUATION.READ']);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'CLAMP-TEST-'.Str::random(4),
            'name' => 'Test Domain Score Invariant',
            'status' => 'PUBLISHED',
        ]);
        $group = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'code' => 'GA',
            'name' => 'Nhóm A',
            'display_order' => 1,
        ]);
        $crit = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $group->id,
            'code' => 'C-1',
            'name' => 'Tiêu chí 1',
            'max_score' => 10,
            'display_order' => 1,
        ]);
        $ind = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $crit->id,
            'code' => 'IND-MAX-10',
            'name' => 'Chỉ tiêu tối đa 10đ',
            'max_score' => 10.0,
            'mandatory' => true,
            'display_order' => 1,
        ]);
        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-EV-'.Str::random(4),
            'product_name' => 'Sản phẩm test điểm vượt trần',
            'category' => 'FRESH_PRODUCE',
            'status' => 'ACTIVE',
        ]);
        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-EV-'.Str::random(5),
            'application_type' => 'FIRST_TIME',
            'status' => 'SUBMITTED',
        ]);
        $level = CouncilLevelModel::firstOrCreate(
            ['code' => 'PROVINCE'],
            ['id' => (string) Str::uuid(), 'name' => 'Cấp Tỉnh', 'level_order' => 1, 'status' => 'ACTIVE']
        );
        $session = EvaluationSessionModel::create([
            'id' => (string) Str::uuid(),
            'application_id' => $app->id,
            'council_level_id' => $level->id,
            'session_name' => 'Phiên test điểm vượt trần',
            'status' => 'OPEN',
        ]);
        EvaluatorAssignmentModel::create([
            'id' => (string) Str::uuid(),
            'evaluation_session_id' => $session->id,
            'evaluator_id' => $evaluator->id,
            'role' => 'REVIEWER',
            'status' => 'ASSIGNED',
        ]);

        // Submitting 99.0 for max_score 10.0 MUST fail with 400 INVALID_EVALUATOR_SCORE
        $this->actingAs($evaluator, 'sanctum')
            ->withHeader('X-Cooperative-ID', $coop->id)
            ->postJson("/api/v1/ocop/evaluation-sessions/{$session->id}/scores", [
                'scores' => [
                    ['indicator_id' => $ind->id, 'score' => 99.0, 'comment' => 'Vượt trần'],
                ],
            ])
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'INVALID_EVALUATOR_SCORE');
    }
}
