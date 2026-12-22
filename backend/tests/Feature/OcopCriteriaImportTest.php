<?php

namespace Tests\Feature;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Cooperative\Infrastructure\Persistence\Models\CooperativeModel;
use Modules\Identity\Infrastructure\Persistence\Models\PermissionModel;
use Modules\Identity\Infrastructure\Persistence\Models\RoleModel;
use Modules\Identity\Infrastructure\Persistence\Models\UserModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use Tests\TestCase;

/**
 * BE-05 / QA-01 / QA-02: nhập bộ tiêu chí từ tệp Word, luồng bản nháp -> phát hành, và các tệp lỗi.
 */
class OcopCriteriaImportTest extends TestCase
{
    private function authHeaders(bool $manage = true): array
    {
        $cooperative = CooperativeModel::create([
            'id' => (string) Str::uuid(),
            'cooperative_code' => 'HTX_IMP_'.Str::random(4),
            'legal_name' => 'Hợp tác xã Test Import',
            'status' => 'ACTIVE',
        ]);
        $roleName = $manage ? 'CRITERIA_IMPORT_ADMIN' : 'CRITERIA_IMPORT_READER';
        $role = RoleModel::firstOrCreate(
            ['name' => $roleName],
            ['id' => (string) Str::uuid(), 'code' => $roleName, 'display_name' => $roleName, 'description' => $roleName]
        );
        $codes = $manage ? ['OCOP_CRITERIA.READ', 'OCOP_CRITERIA.MANAGE'] : ['OCOP_CRITERIA.READ'];
        $ids = [];
        foreach ($codes as $code) {
            $ids[] = PermissionModel::firstOrCreate(
                ['code' => $code],
                ['id' => (string) Str::uuid(), 'name' => $code, 'module' => 'OCOP']
            )->id;
        }
        $role->permissions()->syncWithoutDetaching($ids);
        $user = UserModel::create([
            'id' => (string) Str::uuid(),
            'username' => 'imp_'.Str::random(5),
            'email' => 'imp_'.Str::random(5).'@ocop.vn',
            'password' => Hash::make('password123'),
            'full_name' => 'Import Tester',
            'cooperative_id' => $cooperative->id,
            'status' => 'ACTIVE',
        ]);
        $user->roles()->attach($role->id);

        return [
            'Authorization' => 'Bearer '.$user->createToken('t')->plainTextToken,
            'Accept' => 'application/json',
        ];
    }

    /** @param  array<int, array<int, string>>  $rows */
    private function docxContent(array $rows): string
    {
        $phpWord = new PhpWord;
        $table = $phpWord->addSection()->addTable();
        $table->addRow();
        foreach (['Mã', 'Tên tiêu chí / chỉ tiêu', 'Mô tả minh chứng', 'Điểm tối đa'] as $h) {
            $table->addCell(2000)->addText($h);
        }
        foreach ($rows as $row) {
            $table->addRow();
            foreach ($row as $cell) {
                $table->addCell(2000)->addText($cell);
            }
        }
        $path = tempnam(sys_get_temp_dir(), 'imp').'.docx';
        IOFactory::createWriter($phpWord, 'Word2007')->save($path);
        $content = (string) file_get_contents($path);
        @unlink($path);

        return $content;
    }

    /** Bốn nhóm, mỗi nhóm một chỉ tiêu 25 điểm, tổng đúng 100. */
    private function fourGroupRows(): array
    {
        $rows = [];
        foreach (['A', 'B', 'C', 'D'] as $g) {
            $rows[] = ["PHẦN {$g}", "Nhóm {$g}", '', '25'];
            $rows[] = ["TC-{$g}.1", "Tiêu chí {$g}", '', '25'];
            $rows[] = ["TC-{$g}.1.1".($g === 'A' ? ' (*)' : ''), "Chỉ tiêu {$g}", 'Minh chứng', '25'];
        }

        return $rows;
    }

    private function upload(array $headers, UploadedFile $file, string $code = 'IMP-001')
    {
        return $this->withHeaders($headers)->post('/api/v1/ocop/criteria-versions/import-document', [
            'file' => $file,
            'version_code' => $code,
            'name' => 'Bộ tiêu chí nhập thử',
        ]);
    }

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake((string) config('filesystems.evidence_disk', 'local'));
    }

    public function test_user_without_manage_permission_is_forbidden(): void
    {
        $file = UploadedFile::fake()->createWithContent('bo.docx', $this->docxContent($this->fourGroupRows()));

        $this->upload($this->authHeaders(false), $file)->assertStatus(403);
    }

    public function test_valid_docx_creates_draft_with_four_groups_and_source_file(): void
    {
        $headers = $this->authHeaders();
        $file = UploadedFile::fake()->createWithContent('bo.docx', $this->docxContent($this->fourGroupRows()));

        $response = $this->upload($headers, $file)->assertStatus(201);
        $response->assertJsonPath('data.status', 'DRAFT');
        $response->assertJsonCount(4, 'data.groups');
        $response->assertJsonPath('data.source_reference.import.source_type', 'DOCX');

        $version = CriteriaVersionModel::where('version_code', 'IMP-001')->firstOrFail();
        $mandatory = $version->groups->first()->criteria->first()->indicators->first();
        $this->assertTrue((bool) $mandatory->mandatory, 'Dấu (*) phải thành chỉ tiêu bắt buộc');
        $this->assertSame(100.0, (float) $version->groups->flatMap->criteria->flatMap->indicators->sum('max_score'));

        // Tệp gốc tải về được để đối chiếu
        $this->withHeaders($headers)->get("/api/v1/ocop/criteria-versions/{$version->id}/source-document")->assertOk();
    }

    public function test_imported_draft_with_total_100_can_be_published_but_total_80_cannot(): void
    {
        $headers = $this->authHeaders();

        $ok = UploadedFile::fake()->createWithContent('ok.docx', $this->docxContent($this->fourGroupRows()));
        $okId = $this->upload($headers, $ok, 'IMP-OK')->assertStatus(201)->json('data.id');
        $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$okId}/publish")
            ->assertOk()->assertJsonPath('data.status', 'PUBLISHED');

        $rows = [['PHẦN A', 'Nhóm A', '', '80'], ['TC-A.1', 'Tiêu chí', '', '80'], ['TC-A.1.1', 'Chỉ tiêu', '', '80']];
        $short = UploadedFile::fake()->createWithContent('short.docx', $this->docxContent($rows));
        $shortId = $this->upload($headers, $short, 'IMP-80')->assertStatus(201)->json('data.id');
        $res = $this->withHeaders($headers)->postJson("/api/v1/ocop/criteria-versions/{$shortId}/publish");
        $this->assertGreaterThanOrEqual(400, $res->getStatusCode(), 'Bản nháp tổng 80 điểm không được phát hành');
        $this->assertSame('DRAFT', CriteriaVersionModel::find($shortId)->status);
    }

    public function test_wrong_extension_is_rejected(): void
    {
        $file = UploadedFile::fake()->createWithContent('bo.pdf', $this->docxContent($this->fourGroupRows()));

        $this->upload($this->authHeaders(), $file)->assertStatus(422);
        $this->assertSame(0, CriteriaVersionModel::where('version_code', 'IMP-001')->count());
    }

    public function test_text_file_renamed_to_docx_is_rejected(): void
    {
        $file = UploadedFile::fake()->createWithContent('fake.docx', 'đây chỉ là văn bản thường, không phải Word');

        $this->upload($this->authHeaders(), $file)->assertStatus(422);
        $this->assertSame(0, CriteriaVersionModel::where('version_code', 'IMP-001')->count());
    }

    public function test_corrupted_docx_is_rejected(): void
    {
        $content = substr($this->docxContent($this->fourGroupRows()), 0, 200);
        $file = UploadedFile::fake()->createWithContent('hong.docx', $content);

        $this->upload($this->authHeaders(), $file)->assertStatus(422);
    }

    public function test_docx_without_criteria_table_is_rejected_without_creating_draft(): void
    {
        $phpWord = new PhpWord;
        $phpWord->addSection()->addText('Chỉ có văn bản, không có bảng tiêu chí.');
        $path = tempnam(sys_get_temp_dir(), 'imp').'.docx';
        IOFactory::createWriter($phpWord, 'Word2007')->save($path);
        $file = UploadedFile::fake()->createWithContent('khong-bang.docx', (string) file_get_contents($path));
        @unlink($path);

        $this->upload($this->authHeaders(), $file)->assertStatus(422);
        $this->assertSame(0, CriteriaVersionModel::where('version_code', 'IMP-001')->count());
    }

    public function test_duplicate_version_code_is_rejected(): void
    {
        $headers = $this->authHeaders();
        $content = $this->docxContent($this->fourGroupRows());

        $this->upload($headers, UploadedFile::fake()->createWithContent('a.docx', $content), 'IMP-DUP')->assertStatus(201);
        $this->upload($headers, UploadedFile::fake()->createWithContent('b.docx', $content), 'IMP-DUP')->assertStatus(409);
    }
}
