<?php

namespace Tests\Feature\Security;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\ClamAvInstreamScanner;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Dossier\Infrastructure\Persistence\Models\OcopApplicationModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceModel;
use Modules\Ocop\Evidence\Infrastructure\Persistence\Models\EvidenceVersionModel;
use Modules\Product\Infrastructure\Persistence\Models\ProductModel;
use Tests\TestCase;

/**
 * Fault-Injection & Resilience Verification Tests (Standard #5 / Principle E.4).
 *
 * Verifies graceful degradation (no HTTP 500) when MinIO/S3 is unreachable
 * and strict fail-closed enforcement when ClamAV is unreachable.
 */
class FaultInjectionResilienceTest extends TestCase
{
    use RefreshDatabase;

    public function test_minio_offline_falls_back_gracefully_to_local_disk_without_http_500(): void
    {
        Storage::fake('local');

        // Inject a broken S3/MinIO disk pointing to an unreachable port
        config([
            'filesystems.evidence_disk' => 'fault_minio',
            'filesystems.disks.fault_minio' => [
                'driver' => 's3',
                'key' => 'fault-key',
                'secret' => 'fault-secret',
                'region' => 'us-east-1',
                'bucket' => 'fault-bucket',
                'endpoint' => 'http://127.0.0.1:19999',
                'use_path_style_endpoint' => true,
                'throw' => true,
                'http' => ['connect_timeout' => 1, 'timeout' => 1],
            ],
        ]);

        $coop = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX-FAULT-'.Str::upper(Str::random(4)),
            'legal_name' => 'HTX Kiểm Thử Sự Cố MinIO',
            'status' => 'ACTIVE',
        ]);

        $role = RoleModel::firstOrCreate(
            ['code' => 'HTX_OWNER'],
            ['id' => (string) Str::uuid(), 'name' => 'HTX_OWNER']
        );
        foreach (['OCOP_APPLICATION.READ', 'OCOP_EVIDENCE.READ'] as $code) {
            $perm = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'OCOP']
            );
            $role->permissions()->syncWithoutDetaching([$perm->id]);
        }

        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'username' => 'fault_owner_'.Str::lower(Str::random(5)),
            'email' => 'fault_owner_'.Str::lower(Str::random(5)).'@htx.vn',
            'full_name' => 'Chủ nhiệm kiểm thử sự cố',
            'password' => Hash::make('Secret123!'),
            'status' => 'ACTIVE',
        ]);
        $user->roles()->sync([$role->id]);

        $product = ProductModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_code' => 'PRD-FLT-'.Str::upper(Str::random(4)),
            'product_name' => 'Sản phẩm kiểm thử Fallback',
            'category' => 'FOOD',
            'status' => 'ACTIVE',
        ]);

        $version = CriteriaVersionModel::create([
            'id' => (string) Str::uuid(),
            'version_code' => 'VER-FLT-'.Str::upper(Str::random(4)),
            'name' => 'Bộ tiêu chí kiểm thử sự cố',
            'status' => 'PUBLISHED',
        ]);

        $app = OcopApplicationModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'product_id' => $product->id,
            'criteria_version_id' => $version->id,
            'application_number' => 'HS-FLT-'.Str::upper(Str::random(4)),
            'status' => 'DRAFT',
        ]);

        $localRef = "evidences/{$coop->id}/vietgap_fallback.pdf";
        $pdfBytes = '%PDF-1.4 fallback evidence content %%EOF';
        Storage::disk('local')->put($localRef, $pdfBytes);

        $evidence = EvidenceModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_id' => $coop->id,
            'application_id' => $app->id,
            'title' => 'Chứng nhận VietGAP lưu local fallback',
            'evidence_type' => 'CERTIFICATE',
            'status' => 'VERIFIED',
            'uploaded_by' => $user->id,
        ]);

        $evVersion = EvidenceVersionModel::create([
            'id' => (string) Str::uuid(),
            'evidence_id' => $evidence->id,
            'version_number' => 1,
            'file_reference' => $localRef,
            'file_name' => 'vietgap_fallback.pdf',
            'checksum' => hash('sha256', $pdfBytes),
            'mime_type' => 'application/pdf',
            'file_size' => strlen($pdfBytes),
            'uploaded_by' => $user->id,
            'uploaded_at' => now(),
            'status' => 'ACTIVE',
        ]);
        $evidence->update(['current_version_id' => $evVersion->id]);

        // 1. Direct readiness check with verifyStorage=true must NOT throw 500 when MinIO is offline
        $this->actingAs($user, 'sanctum');
        /** @var OcopReadinessService $readiness */
        $readiness = app(OcopReadinessService::class);
        $report = $readiness->evaluate($app->fresh(), verifyStorage: true);
        $this->assertIsArray($report);
        $this->assertSame(0, $report['evidences']['missing_file_count']);
        $this->assertSame(1, $report['evidences']['total_evidences']);

        // 2. HTTP GET dossier detail returns HTTP 200 cleanly despite unreachable MinIO
        $this->actingAs($user, 'sanctum')
            ->getJson("/api/v1/ocop/applications/{$app->id}")
            ->assertStatus(200)
            ->assertJsonPath('success', true);
    }

    public function test_clamav_unreachable_enforces_fail_closed_and_writes_security_audit(): void
    {
        config([
            'security.malware_scan.enabled' => true,
            'security.malware_scan.fail_closed' => true,
        ]);

        $brokenScanner = new ClamAvInstreamScanner(
            host: '127.0.0.1',
            port: 19998,
            timeoutSeconds: 1
        );

        $guard = new MalwareScanGuard($brokenScanner, app(AuditService::class));
        $file = UploadedFile::fake()->createWithContent('clean.pdf', '%PDF-1.4 benign %%EOF');

        $caughtCode = null;
        try {
            $guard->assertUploadedFileClean($file, null, 'FaultInjectionTest');
        } catch (DomainException $e) {
            $caughtCode = $e->getErrorCode();
        }

        $this->assertSame('ERR_MALWARE_SCANNER_UNAVAILABLE', $caughtCode);
        $this->assertDatabaseHas('audit_events', [
            'action' => 'MALWARE_SCANNER_UNAVAILABLE',
            'entity_type' => 'FaultInjectionTest',
        ]);
    }
}
