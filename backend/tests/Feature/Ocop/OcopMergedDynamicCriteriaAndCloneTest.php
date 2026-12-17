<?php

namespace Tests\Feature\Ocop;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Audit\Infrastructure\Persistence\Models\AuditEventModel;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\MandatoryConditionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\ScoringRuleModel;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

class OcopMergedDynamicCriteriaAndCloneTest extends TestCase
{
    private function createUserWithRole(string $coopId, string $roleCode, array $permCodes = []): UserModel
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
            'username' => strtolower($roleCode).'_'.Str::random(5),
            'email' => strtolower($roleCode).'_'.Str::random(5).'@htx.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'User '.$roleCode,
            'role' => $roleCode,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return $user;
    }

    private function createVersionTree(string $versionCode, string $status = 'PUBLISHED', float $ind1Max = 40.0, float $ind2Max = 60.0): array
    {
        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => $versionCode,
            'name' => "Bộ tiêu chí {$versionCode}",
            'effective_from' => '2025-07-06',
            'source_reference' => ['decision' => $versionCode],
            'status' => $status,
        ]);

        $groupA = CriteriaGroupModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'code' => 'GA',
            'name' => 'Phần A: Sản phẩm',
            'display_order' => 1,
        ]);

        $critA1 = CriterionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_group_id' => $groupA->id,
            'code' => 'TC-A.1',
            'name' => 'Tổ chức sản xuất',
            'max_score' => $ind1Max + $ind2Max,
            'mandatory' => true,
            'display_order' => 1,
        ]);

        $ind1 = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $critA1->id,
            'code' => 'TC-A.1.1',
            'name' => "Chỉ tiêu nguyên liệu ({$versionCode})",
            'max_score' => $ind1Max,
            'mandatory' => true,
            'evidence_requirement' => 'Hợp đồng vùng nguyên liệu',
            'display_order' => 1,
        ]);

        $ind2 = IndicatorModel::create([
            'id' => (string) Str::uuid(),
            'criterion_id' => $critA1->id,
            'code' => 'TC-A.1.2',
            'name' => "Chỉ tiêu liên kết ({$versionCode})",
            'max_score' => $ind2Max,
            'mandatory' => false,
            'evidence_requirement' => 'Biên bản liên kết chuỗi',
            'display_order' => 2,
        ]);

        ScoringRuleModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'rule_code' => 'STAR_4',
            'rule_type' => 'STAR_THRESHOLD',
            'configuration' => ['min_score' => 70],
            'priority' => 1,
            'status' => 'ACTIVE',
        ]);

        MandatoryConditionModel::create([
            'id' => (string) Str::uuid(),
            'criteria_version_id' => $version->id,
            'condition_code' => 'MAND_VIETGAP',
            'name' => 'Bắt buộc có VietGAP',
            'condition_type' => 'INDICATOR_MIN',
            'configuration' => ['code' => 'TC-A.1.1', 'min' => 10],
            'blocking' => true,
        ]);

        return compact('version', 'groupA', 'critA1', 'ind1', 'ind2');
    }

    public function test_clone_criteria_version_deep_copies_tree_audits_and_enforces_rbac_and_duplicate_guard(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-CLN-'.Str::random(4),
            'legal_name' => 'HTX Kiểm thử Clone',
            'status' => 'ACTIVE',
        ]);

        $sysAdmin = $this->createUserWithRole($coop->id, 'SYSTEM_ADMIN');
        $member = $this->createUserWithRole($coop->id, 'HTX_MEMBER', ['OCOP_CRITERIA.READ']);
        $sourceTree = $this->createVersionTree('QD-SRC-2025', 'PUBLISHED', 40.0, 60.0);

        // Unauthorized user cannot clone
        $this->actingAs($member, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$sourceTree['version']->id}/clone", [
                'version_code' => 'QD-UNAUTH-2026',
                'name' => 'Unauthorized Clone',
            ])
            ->assertStatus(403);

        // SYSTEM_ADMIN clones version into DRAFT
        $cloneRes = $this->actingAs($sysAdmin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$sourceTree['version']->id}/clone", [
                'version_code' => 'QD-CLONED-2026',
                'name' => 'Bộ tiêu chí nhân bản 2026',
                'effective_from' => '2026-01-01',
            ])
            ->assertStatus(201);

        $clonedId = $cloneRes->json('data.id');
        $this->assertNotSame($sourceTree['version']->id, $clonedId);
        $this->assertSame('DRAFT', $cloneRes->json('data.status'));
        $this->assertSame('QD-CLONED-2026', $cloneRes->json('data.version_code'));
        $this->assertCount(1, $cloneRes->json('data.groups'));
        $this->assertCount(2, $cloneRes->json('data.groups.0.criteria.0.indicators'));
        $this->assertCount(1, $cloneRes->json('data.scoring_rules'));
        $this->assertCount(1, $cloneRes->json('data.mandatory_conditions'));

        // Duplicate version_code returns 409 DUPLICATE_VERSION_CODE
        $this->actingAs($sysAdmin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$sourceTree['version']->id}/clone", [
                'version_code' => 'QD-CLONED-2026',
                'name' => 'Duplicate Code',
            ])
            ->assertStatus(409)
            ->assertJsonPath('error.code', 'DUPLICATE_VERSION_CODE');

        // Audit log recorded for clone
        $this->assertTrue(
            AuditEventModel::withoutTenantScope()
                ->where('action', 'CRITERIA_VERSION_CLONED')
                ->where('entity_id', $clonedId)
                ->exists()
        );

        // Mutating cloned DRAFT indicator does not mutate source PUBLISHED version
        $clonedIndId = $cloneRes->json('data.groups.0.criteria.0.indicators.0.id');
        $this->assertNotSame($sourceTree['ind1']->id, $clonedIndId);

        $this->actingAs($sysAdmin, 'sanctum')
            ->patchJson("/api/v1/ocop/indicators/{$clonedIndId}", [
                'name' => 'Chỉ tiêu đã sửa trên bản nháp',
                'max_score' => 50,
            ])
            ->assertStatus(200);

        $this->assertSame(40.0, (float) $sourceTree['ind1']->fresh()->max_score);
        $this->assertSame('Chỉ tiêu nguyên liệu (QD-SRC-2025)', $sourceTree['ind1']->fresh()->name);

        // Publish fails when total score != 100 (50 + 60 = 110)
        $this->actingAs($sysAdmin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$clonedId}/publish")
            ->assertStatus(400)
            ->assertJsonPath('error.code', 'TOTAL_SCORE_INVALID');

        // Adjust back to 40 so total == 100 -> publish succeeds
        $this->actingAs($sysAdmin, 'sanctum')
            ->patchJson("/api/v1/ocop/indicators/{$clonedIndId}", ['max_score' => 40])
            ->assertStatus(200);

        $this->actingAs($sysAdmin, 'sanctum')
            ->postJson("/api/v1/ocop/criteria-versions/{$clonedId}/publish")
            ->assertStatus(200)
            ->assertJsonPath('data.status', 'PUBLISHED');
    }

    public function test_shared_indicator_codes_resolve_strictly_by_application_criteria_version(): void
    {
        Storage::fake('local');

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-SCP-'.Str::random(4),
            'legal_name' => 'HTX Cô Lập Phiên Bản',
            'status' => 'ACTIVE',
        ]);

        $owner = $this->createUserWithRole($coop->id, 'HTX_OWNER', [
            'OCOP_APPLICATION.READ',
            'OCOP_APPLICATION.CREATE',
            'OCOP_APPLICATION.UPDATE',
            'OCOP_EVIDENCE.READ',
            'OCOP_EVIDENCE.UPLOAD',
        ]);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-SCP-01',
            'product_name' => 'Ớt chuông Đa phiên bản',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);

        // Both versions share indicator code 'TC-A.1.1'
        $treeV1 = $this->createVersionTree('QD-V1-2023', 'PUBLISHED', 40.0, 60.0);
        $treeV2 = $this->createVersionTree('QD-V2-2025', 'PUBLISHED', 45.0, 55.0);

        $appV2 = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $treeV2['version']->id,
            'application_number' => 'HS-V2-001',
            'application_type' => 'NEW',
            'eval_level' => 'PROVINCE',
            'status' => 'DRAFT',
        ]);

        // 1. Self-assessment using code 'TC-A.1.1' MUST resolve to V2 indicator, not V1
        $saRes = $this->actingAs($owner, 'sanctum')
            ->postJson("/api/v1/ocop/applications/{$appV2->id}/self-assessments", [
                'indicator_id' => 'TC-A.1.1',
                'score' => 42.0,
                'explanation' => 'Chấm đúng theo phiên bản V2',
            ])
            ->assertStatus(201);

        $this->assertSame($treeV2['ind1']->id, $saRes->json('data.indicator_id'));
        $this->assertNotSame($treeV1['ind1']->id, $saRes->json('data.indicator_id'));

        // 2. Self-assessment using UUID from V1 MUST fail with 422 ERR_INDICATOR_VERSION_MISMATCH
        $this->actingAs($owner, 'sanctum')
            ->postJson("/api/v1/ocop/applications/{$appV2->id}/self-assessments", [
                'indicator_id' => $treeV1['ind1']->id,
                'score' => 20.0,
            ])
            ->assertStatus(422)
            ->assertJsonPath('error.code', 'ERR_INDICATOR_VERSION_MISMATCH');

        // 3. Self-assessment using unknown code returns 404 INDICATOR_NOT_FOUND
        $this->actingAs($owner, 'sanctum')
            ->postJson("/api/v1/ocop/applications/{$appV2->id}/self-assessments", [
                'indicator_id' => 'TC-NON-EXISTENT',
                'score' => 10.0,
            ])
            ->assertStatus(404)
            ->assertJsonPath('error.code', 'INDICATOR_NOT_FOUND');

        // 4. Upload evidence with indicator code 'TC-A.1.1' attaches strictly to V2 indicator
        $pdfFile = UploadedFile::fake()->createWithContent('v2_contract.pdf', "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF");
        $uploadRes = $this->actingAs($owner, 'sanctum')
            ->post("/api/v1/ocop/applications/{$appV2->id}/evidences", [
                'file' => $pdfFile,
                'title' => 'Hợp đồng vùng nguyên liệu V2',
                'evidence_type' => 'LEGAL_DOCUMENT',
                'indicator_id' => 'TC-A.1.1',
            ], ['Accept' => 'application/json'])
            ->assertStatus(201);

        $uploadedEvId = $uploadRes->json('data.id');
        $this->assertTrue(
            DB::table('evidence_links')
                ->where('evidence_id', $uploadedEvId)
                ->where('indicator_id', $treeV2['ind1']->id)
                ->exists()
        );
        $this->assertFalse(
            DB::table('evidence_links')
                ->where('evidence_id', $uploadedEvId)
                ->where('indicator_id', $treeV1['ind1']->id)
                ->exists()
        );

        // 5. Link evidence by code 'TC-A.1.2' links strictly to V2 indicator
        $this->actingAs($owner, 'sanctum')
            ->postJson("/api/v1/ocop/evidences/{$uploadedEvId}/links", [
                'indicator_id' => 'TC-A.1.2',
            ])
            ->assertStatus(201);

        $this->assertTrue(
            DB::table('evidence_links')
                ->where('evidence_id', $uploadedEvId)
                ->where('indicator_id', $treeV2['ind2']->id)
                ->exists()
        );
        $this->assertFalse(
            DB::table('evidence_links')
                ->where('evidence_id', $uploadedEvId)
                ->where('indicator_id', $treeV1['ind2']->id)
                ->exists()
        );
    }

    public function test_evidence_resource_reports_zero_kb_and_accurate_expiry_statuses(): void
    {
        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-EVR-'.Str::random(4),
            'legal_name' => 'HTX Kiểm thử Hiệu lực Minh chứng',
            'status' => 'ACTIVE',
        ]);

        $owner = $this->createUserWithRole($coop->id, 'HTX_OWNER', [
            'OCOP_APPLICATION.READ',
            'OCOP_EVIDENCE.READ',
        ]);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'SP-EVR-01',
            'product_name' => 'Ớt chuông Hiệu lực',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);

        $tree = $this->createVersionTree('QD-EVR-2025', 'PUBLISHED', 40.0, 60.0);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $tree['version']->id,
            'application_number' => 'HS-EVR-001',
            'application_type' => 'NEW',
            'eval_level' => 'PROVINCE',
            'status' => 'DRAFT',
        ]);

        $cases = [
            ['title' => 'Minh chứng không thời hạn (0B)', 'valid_to' => null, 'file_size' => 0, 'expected_expiry' => 'NO_EXPIRY', 'expected_size' => '0 KB'],
            ['title' => 'Minh chứng đã hết hạn', 'valid_to' => now()->subDays(5)->toDateString(), 'file_size' => 2048, 'expected_expiry' => 'EXPIRED', 'expected_size' => '2 KB'],
            ['title' => 'Minh chứng sắp hết hạn', 'valid_to' => now()->addDays(10)->toDateString(), 'file_size' => 1536, 'expected_expiry' => 'EXPIRING_SOON', 'expected_size' => '2 KB'],
            ['title' => 'Minh chứng còn hạn dài', 'valid_to' => now()->addDays(90)->toDateString(), 'file_size' => 4096, 'expected_expiry' => 'VALID', 'expected_size' => '4 KB'],
        ];

        foreach ($cases as $idx => $case) {
            $ev = EvidenceModel::create([
                'id' => (string) Str::uuid(),
                'cooperative_id' => $coop->id,
                'application_id' => $app->id,
                'title' => $case['title'],
                'evidence_type' => 'CERTIFICATE',
                'source_type' => 'UPLOAD',
                'status' => 'ACTIVE',
                'valid_from' => now()->subMonths(6)->toDateString(),
                'valid_to' => $case['valid_to'],
            ]);

            $ver = EvidenceVersionModel::create([
                'id' => (string) Str::uuid(),
                'evidence_id' => $ev->id,
                'version_number' => 1,
                'file_reference' => "evidences/test_{$idx}.pdf",
                'file_name' => "test_{$idx}.pdf",
                'file_size' => $case['file_size'],
                'mime_type' => 'application/pdf',
                'checksum' => hash('sha256', "test_{$idx}"),
                'uploaded_by' => $owner->id,
                'uploaded_at' => now(),
                'status' => 'ACTIVE',
            ]);
            $ev->update(['current_version_id' => $ver->id]);
        }

        $res = $this->actingAs($owner, 'sanctum')
            ->getJson("/api/v1/ocop/applications/{$app->id}/evidences")
            ->assertStatus(200);

        $items = collect($res->json('data'))->keyBy('title');
        foreach ($cases as $case) {
            $item = $items->get($case['title']);
            $this->assertNotNull($item);
            $this->assertSame($case['expected_expiry'], $item['expiry_status']);
            $this->assertSame($case['expected_size'], $item['file_size']);
        }
    }
}
