<?php

namespace Modules\Ocop\Criteria\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use App\Shared\Infrastructure\Security\MalwareScanGuard;
use App\Shared\Infrastructure\Security\UploadedFileSecurityValidator;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Audit\Application\Services\AuditService;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;
use PhpOffice\PhpWord\Element\AbstractElement;
use PhpOffice\PhpWord\Element\Cell;
use PhpOffice\PhpWord\Element\Table;
use PhpOffice\PhpWord\IOFactory;

/**
 * BE-05: nhập bộ tiêu chí từ tệp Word (.docx) thành một phiên bản DRAFT.
 *
 * Quy tắc:
 *  - Chỉ cộng điểm ở cấp chỉ tiêu (Indicator). Điểm ghi ở dòng Nhóm / Tiêu chí cha chỉ dùng để đối chiếu,
 *    lệch thì ghi vào `warnings`, không tự cộng thêm.
 *  - Dòng bất thường không làm hỏng dữ liệu: bỏ qua hoặc gắn cảnh báo để người dùng sửa ở màn hình Split-View.
 *  - Tệp không bóc được nhóm nào thì từ chối, không tạo bản nháp rác.
 */
class CriteriaDocumentImportService
{
    public const MAX_BYTES = 10 * 1024 * 1024;

    private const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;

    private const MAX_RAW_ROWS = 800;

    private const DOCX_MIMES = [
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/zip',
        'application/x-zip-compressed',
        'application/octet-stream',
    ];

    private readonly UploadedFileSecurityValidator $fileSecurityValidator;

    public function __construct(
        private readonly MalwareScanGuard $malwareGuard,
        private readonly AuditService $auditService,
        ?UploadedFileSecurityValidator $fileSecurityValidator = null
    ) {
        $this->fileSecurityValidator = $fileSecurityValidator ?? new UploadedFileSecurityValidator;
    }

    /**
     * @return array{version: CriteriaVersionModel, warnings: array<int, array<string, mixed>>}
     */
    public function importDocx(
        UploadedFile $file,
        string $versionCode,
        string $name,
        ?string $effectiveFrom = null,
        ?string $effectiveTo = null
    ): array {
        $versionCode = trim($versionCode);
        if (CriteriaVersionModel::where('version_code', $versionCode)->exists()) {
            throw new DomainException("Mã phiên bản tiêu chí [{$versionCode}] đã tồn tại trong hệ thống", 'DUPLICATE_VERSION_CODE', null, 409);
        }

        $path = $file->getRealPath();
        $safeOriginalName = $this->assertValidDocx($file, (string) $path);
        // Quét mã độc theo chính sách chung của hệ thống (fail-closed, có ghi audit). Bộ tiêu chí là dữ liệu hệ thống nên không gắn HTX.
        $this->malwareGuard->assertUploadedFileClean($file, null, 'OCOP_CRITERIA_IMPORT');

        $parsed = $this->parse((string) $path);

        $versionId = (string) Str::uuid();
        $disk = (string) config('filesystems.evidence_disk', 'local');
        $storedPath = "criteria-imports/{$versionId}/source.docx";
        try {
            Storage::disk($disk)->putFileAs("criteria-imports/{$versionId}", $file, 'source.docx');
        } catch (\Throwable $storageError) {
            if ($disk === 'local') {
                throw $storageError;
            }
            Log::warning('Primary evidence disk unavailable for OCOP criteria import, falling back to local disk', [
                'disk' => $disk,
                'error' => $storageError->getMessage(),
            ]);
            $disk = 'local';
            Storage::disk('local')->putFileAs("criteria-imports/{$versionId}", $file, 'source.docx');
        }

        try {
            $version = DB::transaction(function () use ($parsed, $versionId, $versionCode, $name, $effectiveFrom, $effectiveTo, $safeOriginalName, $disk, $storedPath, $path) {
                $version = CriteriaVersionModel::create([
                    'id' => $versionId,
                    'version_code' => $versionCode,
                    'name' => trim($name),
                    'effective_from' => $effectiveFrom,
                    'effective_to' => $effectiveTo,
                    'evidence_checklist_schema' => !empty($parsed['evidence_checklist_schema']) ? $parsed['evidence_checklist_schema'] : null,
                    'source_reference' => [
                        'import' => [
                            'source_type' => 'DOCX',
                            'original_name' => $safeOriginalName,
                            'disk' => $disk,
                            'path' => $storedPath,
                            'sha256' => hash_file('sha256', (string) $path),
                            'imported_at' => now()->toIso8601String(),
                            'warnings' => $parsed['warnings'],
                            'raw_rows' => $parsed['raw_rows'],
                        ],
                    ],
                    'status' => 'DRAFT',
                ]);

                $this->persistTree($version, $parsed['groups']);

                return $version;
            });
        } catch (\Throwable $e) {
            Storage::disk($disk)->delete($storedPath);
            throw $e;
        }

        $this->auditService->log(
            action: 'CRITERIA_VERSION_IMPORTED',
            entityType: 'CriteriaVersion',
            entityId: $version->id,
            after: ['version_code' => $version->version_code, 'source' => 'DOCX', 'warning_count' => count($parsed['warnings'])]
        );

        return [
            'version' => $version->load(['groups.criteria.indicators', 'scoringRules', 'mandatoryConditions']),
            'warnings' => $parsed['warnings'],
        ];
    }

    /**
     * Xem trước danh sách các bộ tiêu chí sản phẩm (1 hoặc nhiều bộ 20–28 bộ) trong cùng 1 tệp Word (.docx).
     *
     * @return array{is_multi_set: bool, set_count: int, detected_sets: array<int, array<string, mixed>>}
     */
    public function previewMultiDocx(UploadedFile $file): array
    {
        $path = (string) $file->getRealPath();
        $this->assertValidDocx($file, $path);
        $this->malwareGuard->assertUploadedFileClean($file, null, 'OCOP_CRITERIA_IMPORT_PREVIEW');

        $sets = $this->parseMultiSets($path);

        return [
            'is_multi_set' => count($sets) > 1,
            'set_count' => count($sets),
            'detected_sets' => array_map(fn (array $s) => [
                'index' => $s['index'],
                'suggested_product_group_code' => $s['suggested_product_group_code'],
                'suggested_name' => $s['suggested_name'],
                'group_count' => count($s['groups']),
                'indicator_count' => $s['indicator_count'],
                'total_score' => $s['total_score'],
                'warning_count' => count($s['warnings']),
            ], $sets),
        ];
    }

    /**
     * Nhập hàng loạt nhiều bộ sản phẩm OCOP từ 1 tệp Word tổng thành các bản nháp DRAFT riêng biệt.
     *
     * @param  array<int, int>  $selectedIndexes
     * @return array<int, array{version: CriteriaVersionModel, warnings: array<int, array<string, mixed>>}>
     */
    public function importBatchDocx(
        UploadedFile $file,
        string $versionCodePrefix,
        array $selectedIndexes = [],
        ?string $effectiveFrom = null,
        ?string $effectiveTo = null
    ): array {
        $prefix = trim($versionCodePrefix);
        if ($prefix === '') {
            throw new DomainException('Tiền tố mã phiên bản không được để trống', 'INVALID_VERSION_PREFIX', null, 422);
        }

        $path = (string) $file->getRealPath();
        $safeOriginalName = $this->assertValidDocx($file, $path);
        $this->malwareGuard->assertUploadedFileClean($file, null, 'OCOP_CRITERIA_BATCH_IMPORT');

        $sets = $this->parseMultiSets($path);
        $targetSets = empty($selectedIndexes)
            ? $sets
            : array_values(array_filter($sets, fn (array $s) => in_array($s['index'], $selectedIndexes, true)));

        if (empty($targetSets)) {
            throw new DomainException('Không có bộ sản phẩm nào được chọn để nhập', 'CRITERIA_IMPORT_EMPTY', null, 422);
        }

        $fileHash = hash_file('sha256', $path);
        $disk = (string) config('filesystems.evidence_disk', 'local');
        $created = [];

        $storedPaths = [];
        try {
            $created = DB::transaction(function () use (
                $targetSets,
                $prefix,
                $effectiveFrom,
                $effectiveTo,
                $safeOriginalName,
                $file,
                $fileHash,
                &$disk,
                &$storedPaths
            ) {
                $results = [];
                foreach ($targetSets as $set) {
                    $groupCode = $set['suggested_product_group_code'];
                    $versionCode = mb_substr("{$prefix}-{$groupCode}", 0, 100);
                    if (CriteriaVersionModel::where('version_code', $versionCode)->exists()) {
                        throw new DomainException("Mã phiên bản tiêu chí [{$versionCode}] đã tồn tại trong hệ thống", 'DUPLICATE_VERSION_CODE', null, 409);
                    }

                    $versionId = (string) Str::uuid();
                    $storedPath = "criteria-imports/{$versionId}/source.docx";
                    try {
                        Storage::disk($disk)->putFileAs("criteria-imports/{$versionId}", $file, 'source.docx');
                    } catch (\Throwable) {
                        $disk = 'local';
                        Storage::disk('local')->putFileAs("criteria-imports/{$versionId}", $file, 'source.docx');
                    }
                    $storedPaths[] = [$disk, $storedPath];

                    $version = CriteriaVersionModel::create([
                        'id' => $versionId,
                        'version_code' => $versionCode,
                        'product_group_code' => $groupCode,
                        'name' => mb_substr($set['suggested_name'], 0, 255),
                        'effective_from' => $effectiveFrom,
                        'effective_to' => $effectiveTo,
                        'evidence_checklist_schema' => !empty($set['evidence_checklist_schema']) ? $set['evidence_checklist_schema'] : null,
                        'source_reference' => [
                            'import' => [
                                'source_type' => 'DOCX_BATCH',
                                'original_name' => $safeOriginalName,
                                'set_index' => $set['index'],
                                'disk' => $disk,
                                'path' => $storedPath,
                                'sha256' => $fileHash,
                                'imported_at' => now()->toIso8601String(),
                                'warnings' => $set['warnings'],
                                'raw_rows' => $set['raw_rows'],
                            ],
                        ],
                        'status' => 'DRAFT',
                    ]);

                    $this->persistTree($version, $set['groups']);
                    $results[] = [
                        'version' => $version->load(['groups.criteria.indicators', 'scoringRules', 'mandatoryConditions']),
                        'warnings' => $set['warnings'],
                    ];
                }

                return $results;
            });
        } catch (\Throwable $e) {
            foreach ($storedPaths as [$d, $p]) {
                try {
                    Storage::disk($d)->delete($p);
                } catch (\Throwable) {
                    // ignore cleanup failure
                }
            }
            throw $e;
        }

        $this->auditService->log(
            action: 'CRITERIA_VERSION_BATCH_IMPORTED',
            entityType: 'CriteriaVersion',
            entityId: $created[0]['version']->id,
            after: [
                'prefix' => $prefix,
                'count' => count($created),
                'version_codes' => array_map(fn ($r) => $r['version']->version_code, $created),
            ]
        );

        return $created;
    }

    /**
     * Tách tệp Word tổng (1 hoặc nhiều bộ sản phẩm OCOP) thành các tập dữ liệu độc lập theo bảng / tiêu đề bộ sản phẩm.
     *
     * @return array<int, array<string, mixed>>
     */
    public function parseMultiSets(string $path): array
    {
        try {
            $phpWord = IOFactory::load($path, 'Word2007');
        } catch (\Throwable $e) {
            Log::warning('Failed to parse multi-set OCOP criteria DOCX file', [
                'exception' => get_class($e),
                'message' => $e->getMessage(),
            ]);
            throw new DomainException('Không đọc được nội dung tệp Word', 'INVALID_IMPORT_FILE', null, 422);
        }

        $orderedItems = [];
        foreach ($phpWord->getSections() as $section) {
            foreach ($section->getElements() as $element) {
                if ($element instanceof Table) {
                    $orderedItems[] = ['kind' => 'table', 'element' => $element];
                } else {
                    $text = $this->normalizeSpace($this->elementText($element));
                    if ($text !== '') {
                        $orderedItems[] = ['kind' => 'text', 'text' => $text];
                    }
                }
            }
        }

        $setBuckets = [];
        $currentBucketIndex = -1;
        $pendingHeading = null;
        $pendingGroupCode = null;
        $sharedChecklist = [];

        foreach ($orderedItems as $item) {
            if ($item['kind'] === 'text') {
                $txt = $item['text'];
                if (preg_match('/^(?:BỘ\s+(?:TIÊU\s+CHÍ\s+)?SẢN\s+PHẨM|NHÓM\s+SẢN\s+PHẨM|BỘ\s+SỐ|PHỤ\s+LỤC)\s*(?:SỐ\s*)?(\d{1,2})?\s*[:.\-–]?\s*(.*)$/iu', $txt, $m)) {
                    $num = isset($m[1]) && $m[1] !== '' ? str_pad($m[1], 2, '0', STR_PAD_LEFT) : null;
                    $pendingGroupCode = $num ? "SP{$num}" : null;
                    $pendingHeading = trim($txt);
                }

                continue;
            }

            /** @var Table $table */
            $table = $item['element'];
            $rows = [];
            foreach ($table->getRows() as $row) {
                $cells = [];
                foreach ($row->getCells() as $cell) {
                    $cells[] = $this->cellText($cell);
                }
                $rows[] = $cells;
            }

            [$columns, $headerAt] = $this->detectColumns($rows);
            if ($columns === null) {
                $checklist = $this->tryParseChecklistTable($rows);
                if (!empty($checklist)) {
                    if ($currentBucketIndex >= 0) {
                        $setBuckets[$currentBucketIndex]['checklist'] = array_merge($setBuckets[$currentBucketIndex]['checklist'], $checklist);
                    } else {
                        $sharedChecklist = array_merge($sharedChecklist, $checklist);
                    }
                }

                continue;
            }

            $startsNewSet = ($currentBucketIndex < 0) || ($pendingHeading !== null);
            if (!$startsNewSet && $currentBucketIndex >= 0) {
                // Nếu bảng hiện tại đã đạt ~90-100đ và bảng tiếp theo mở lại 1 nhóm mới, tách thành bộ sản phẩm kế tiếp
                $currentSum = $this->estimateBucketScore($setBuckets[$currentBucketIndex]['tables']);
                if ($currentSum >= 90.0 && $this->tableStartsWithGroup($rows, $columns, $headerAt)) {
                    $startsNewSet = true;
                }
            }

            if ($startsNewSet) {
                $nextNum = count($setBuckets) + 1;
                $setBuckets[] = [
                    'index' => $nextNum,
                    'suggested_product_group_code' => $pendingGroupCode ?: 'SP'.str_pad((string) $nextNum, 2, '0', STR_PAD_LEFT),
                    'suggested_name' => $pendingHeading ?: "Bộ tiêu chí sản phẩm OCOP #{$nextNum}",
                    'tables' => [],
                    'checklist' => [],
                ];
                $currentBucketIndex = count($setBuckets) - 1;
                $pendingHeading = null;
                $pendingGroupCode = null;
            }

            $setBuckets[$currentBucketIndex]['tables'][] = [
                'rows' => $rows,
                'columns' => $columns,
                'headerAt' => $headerAt,
            ];
        }

        if (empty($setBuckets)) {
            throw new DomainException(
                'Không bóc được nhóm, tiêu chí hay chỉ tiêu nào từ tệp. Kiểm tra bảng có hàng tiêu đề Mã / Tên / Điểm tối đa.',
                'CRITERIA_IMPORT_EMPTY',
                null,
                422
            );
        }

        $parsedSets = [];
        foreach ($setBuckets as $bucket) {
            $parsed = $this->parseTableGroup($bucket['tables']);
            $indicatorCount = 0;
            $totalScore = 0.0;
            foreach ($parsed['groups'] as $g) {
                $totalScore += (float) ($g['sum'] ?? 0);
                foreach ($g['criteria'] as $c) {
                    $indicatorCount += count($c['indicators']);
                }
            }

            $parsedSets[] = [
                'index' => $bucket['index'],
                'suggested_product_group_code' => $bucket['suggested_product_group_code'],
                'suggested_name' => $bucket['suggested_name'],
                'groups' => $parsed['groups'],
                'warnings' => $parsed['warnings'],
                'raw_rows' => $parsed['raw_rows'],
                'evidence_checklist_schema' => !empty($bucket['checklist']) ? $bucket['checklist'] : $sharedChecklist,
                'indicator_count' => $indicatorCount,
                'total_score' => round($totalScore, 1),
            ];
        }

        return $parsedSets;
    }

    /**
     * @param  array<int, array{rows: array<int, array<int, string>>, columns: array<string, int>, headerAt: int}>  $tableEntries
     * @return array{groups: array<int, array<string, mixed>>, warnings: array<int, array<string, mixed>>, raw_rows: array<int, array<string, mixed>>}
     */
    private function parseTableGroup(array $tableEntries): array
    {
        $warnings = [];
        $rawRows = [];
        $rowIndex = 0;
        $groups = [];
        $currentGroup = null;
        $currentCriterion = null;
        $currentIndicator = null;

        foreach ($tableEntries as $entry) {
            $rows = $entry['rows'];
            $columns = $entry['columns'];
            $headerAt = $entry['headerAt'];

            foreach ($rows as $i => $cells) {
                if ($i <= $headerAt) {
                    continue;
                }
                $codeRaw = trim($cells[$columns['code']] ?? '');
                $nameRaw = trim($cells[$columns['name']] ?? '');
                $evidence = isset($columns['evidence']) ? trim($cells[$columns['evidence']] ?? '') : '';
                $scoreRaw = isset($columns['score']) ? trim($cells[$columns['score']] ?? '') : '';
                if ($codeRaw === '' && $nameRaw === '' && $scoreRaw === '' && $evidence === '') {
                    continue;
                }

                $rowIndex++;
                if ($rowIndex <= self::MAX_RAW_ROWS) {
                    $rawRows[] = ['row' => $rowIndex, 'cells' => $cells];
                }

                $mandatory = (bool) preg_match('/\(\s*\*\s*\)/u', $codeRaw.' '.$nameRaw);
                $code = $this->cleanCode($codeRaw);
                $name = $this->cleanName($nameRaw);
                $score = $this->parseScore($scoreRaw);
                [$level, $code, $name] = $this->classify($code, $name);

                if ($level === 'continuation') {
                    $extra = trim($name.' '.$evidence);
                    if ($currentIndicator !== null && $extra !== '') {
                        $current = &$groups[$currentIndicator[0]]['criteria'][$currentIndicator[1]]['indicators'][$currentIndicator[2]];
                        $current['evidence'] = trim($current['evidence'].' '.$extra);
                        unset($current);
                    }

                    continue;
                }

                if ($level === 'group') {
                    $groups[] = ['code' => $code, 'name' => $name, 'declared' => $score, 'row' => $rowIndex, 'criteria' => []];
                    $currentGroup = count($groups) - 1;
                    $currentCriterion = null;
                    $currentIndicator = null;

                    continue;
                }

                if ($currentGroup === null) {
                    $groups[] = ['code' => 'NHOM-IMPORT', 'name' => 'Nhóm chưa xác định (tạo tự động khi nhập)', 'declared' => null, 'row' => $rowIndex, 'criteria' => []];
                    $currentGroup = 0;
                    $warnings[] = $this->warn($rowIndex, $code, 'Chưa có dòng Nhóm trước dòng này, hệ thống tạo nhóm tạm để giữ dữ liệu.');
                }

                if ($level === 'criterion') {
                    $groups[$currentGroup]['criteria'][] = ['code' => $code, 'name' => $name, 'declared' => $score, 'row' => $rowIndex, 'indicators' => []];
                    $currentCriterion = count($groups[$currentGroup]['criteria']) - 1;
                    $currentIndicator = null;

                    continue;
                }

                if ($currentCriterion === null) {
                    $groups[$currentGroup]['criteria'][] = ['code' => 'TC-IMPORT', 'name' => 'Tiêu chí chưa xác định (tạo tự động khi nhập)', 'declared' => null, 'row' => $rowIndex, 'indicators' => []];
                    $currentCriterion = count($groups[$currentGroup]['criteria']) - 1;
                }
                if ($score === null) {
                    $warnings[] = $this->warn($rowIndex, $code, "Chỉ tiêu [{$code}] không đọc được điểm tối đa, tạm đặt 0.");
                    $score = 0.0;
                }
                $groups[$currentGroup]['criteria'][$currentCriterion]['indicators'][] = [
                    'code' => $code,
                    'name' => $name,
                    'max_score' => $score,
                    'mandatory' => $mandatory,
                    'evidence' => $evidence,
                    'row' => $rowIndex,
                ];
                $currentIndicator = [$currentGroup, $currentCriterion, count($groups[$currentGroup]['criteria'][$currentCriterion]['indicators']) - 1];
            }
        }

        $groups = $this->reconcile($groups, $warnings);

        return ['groups' => $groups, 'warnings' => $warnings, 'raw_rows' => $rawRows];
    }

    /**
     * @param  array<int, array{rows: array<int, array<int, string>>, columns: array<string, int>, headerAt: int}>  $tableEntries
     */
    private function estimateBucketScore(array $tableEntries): float
    {
        $parsed = $this->parseTableGroup($tableEntries);
        $sum = 0.0;
        foreach ($parsed['groups'] as $g) {
            $sum += (float) ($g['sum'] ?? 0);
        }

        return $sum;
    }

    /**
     * @param  array<int, array<int, string>>  $rows
     * @param  array<string, int>  $columns
     */
    private function tableStartsWithGroup(array $rows, array $columns, int $headerAt): bool
    {
        foreach ($rows as $i => $cells) {
            if ($i <= $headerAt) {
                continue;
            }
            $codeRaw = trim($cells[$columns['code']] ?? '');
            $nameRaw = trim($cells[$columns['name']] ?? '');
            if ($codeRaw === '' && $nameRaw === '') {
                continue;
            }
            [$level] = $this->classify($this->cleanCode($codeRaw), $this->cleanName($nameRaw));

            return $level === 'group';
        }

        return false;
    }

    // ------------------------------------------------------------------ validation

    private function assertValidDocx(UploadedFile $file, string $path): string
    {
        if (strtolower((string) $file->getClientOriginalExtension()) !== 'docx') {
            throw new DomainException('Chỉ nhận tệp Word định dạng .docx', 'INVALID_IMPORT_FILE', null, 422);
        }
        if ($path === '' || !is_file($path) || filesize($path) === 0) {
            throw new DomainException('Tệp tải lên bị rỗng hoặc không đọc được', 'INVALID_IMPORT_FILE', null, 422);
        }
        if (filesize($path) > self::MAX_BYTES) {
            throw new DomainException('Tệp vượt quá giới hạn 10 MB', 'IMPORT_FILE_TOO_LARGE', null, 422);
        }

        // Kiểm tra bảo mật OWASP ASVS V12: chữ ký thực, XXE/DTD, VBA Macro, Zip Slip, Zip Bomb và làm sạch tên tệp.
        $validated = $this->fileSecurityValidator->validateEvidenceFile($file, self::MAX_BYTES);
        if ($validated['mime_type'] !== UploadedFileSecurityValidator::DOCX_MIME) {
            throw new DomainException('Nội dung tệp không phải tài liệu Word (.docx) hợp lệ', 'INVALID_IMPORT_FILE', null, 422);
        }

        $zip = new \ZipArchive;
        if ($zip->open($path, \ZipArchive::RDONLY) !== true) {
            throw new DomainException('Không mở được tệp .docx (tệp hỏng hoặc không đúng định dạng)', 'INVALID_IMPORT_FILE', null, 422);
        }
        try {
            $document = $zip->statName('word/document.xml');
            if ($document === false || ($document['size'] ?? 0) > self::MAX_UNCOMPRESSED_BYTES) {
                throw new DomainException('Nội dung tài liệu quá lớn để xử lý', 'IMPORT_FILE_TOO_LARGE', null, 422);
            }
        } finally {
            $zip->close();
        }

        return $validated['safe_original_name'];
    }

    // ------------------------------------------------------------------ parsing

    /**
     * @return array{groups: array<int, array<string, mixed>>, warnings: array<int, array<string, mixed>>, raw_rows: array<int, array<string, mixed>>}
     */
    public function parse(string $path): array
    {
        try {
            $phpWord = IOFactory::load($path, 'Word2007');
        } catch (\Throwable $e) {
            Log::warning('Failed to parse OCOP criteria DOCX file', [
                'exception' => get_class($e),
                'message' => $e->getMessage(),
            ]);
            throw new DomainException('Không đọc được nội dung tệp Word', 'INVALID_IMPORT_FILE', null, 422);
        }

        $tables = [];
        foreach ($phpWord->getSections() as $section) {
            foreach ($section->getElements() as $element) {
                if ($element instanceof Table) {
                    $tables[] = $element;
                }
            }
        }

        $warnings = [];
        $rawRows = [];
        $evidenceChecklistSchema = [];
        $rowIndex = 0;
        $groups = [];
        $currentGroup = null;
        $currentCriterion = null;
        $currentIndicator = null;
        $seenAny = false;

        foreach ($tables as $tableNo => $table) {
            $rows = [];
            foreach ($table->getRows() as $row) {
                $cells = [];
                foreach ($row->getCells() as $cell) {
                    $cells[] = $this->cellText($cell);
                }
                $rows[] = $cells;
            }

            [$columns, $headerAt] = $this->detectColumns($rows);
            if ($columns === null) {
                $checklistItems = $this->tryParseChecklistTable($rows);
                if (!empty($checklistItems)) {
                    $evidenceChecklistSchema = array_merge($evidenceChecklistSchema, $checklistItems);

                    continue;
                }
                if (count($rows) > 1) {
                    $warnings[] = $this->warn(null, null, 'Bảng '.($tableNo + 1).' không có hàng tiêu đề Mã / Tên / Điểm tối đa nên đã bỏ qua.');
                }

                continue;
            }

            foreach ($rows as $i => $cells) {
                if ($i <= $headerAt) {
                    continue;
                }
                $codeRaw = trim($cells[$columns['code']] ?? '');
                $nameRaw = trim($cells[$columns['name']] ?? '');
                $evidence = isset($columns['evidence']) ? trim($cells[$columns['evidence']] ?? '') : '';
                $scoreRaw = isset($columns['score']) ? trim($cells[$columns['score']] ?? '') : '';
                if ($codeRaw === '' && $nameRaw === '' && $scoreRaw === '' && $evidence === '') {
                    continue;
                }

                $rowIndex++;
                if ($rowIndex <= self::MAX_RAW_ROWS) {
                    $rawRows[] = ['row' => $rowIndex, 'cells' => $cells];
                }
                $seenAny = true;

                $mandatory = (bool) preg_match('/\(\s*\*\s*\)/u', $codeRaw.' '.$nameRaw);
                $code = $this->cleanCode($codeRaw);
                $name = $this->cleanName($nameRaw);
                $score = $this->parseScore($scoreRaw);
                [$level, $code, $name] = $this->classify($code, $name);

                if ($level === 'continuation') {
                    $extra = trim($name.' '.$evidence);
                    if ($currentIndicator !== null && $extra !== '') {
                        $current = &$groups[$currentIndicator[0]]['criteria'][$currentIndicator[1]]['indicators'][$currentIndicator[2]];
                        $current['evidence'] = trim($current['evidence'].' '.$extra);
                        unset($current);
                    } else {
                        $warnings[] = $this->warn($rowIndex, null, 'Dòng không có mã chỉ tiêu và không thuộc chỉ tiêu nào, đã bỏ qua.');
                    }

                    continue;
                }

                if ($level === 'group') {
                    $groups[] = ['code' => $code, 'name' => $name, 'declared' => $score, 'row' => $rowIndex, 'criteria' => []];
                    $currentGroup = count($groups) - 1;
                    $currentCriterion = null;
                    $currentIndicator = null;

                    continue;
                }

                if ($currentGroup === null) {
                    $groups[] = ['code' => 'NHOM-IMPORT', 'name' => 'Nhóm chưa xác định (tạo tự động khi nhập)', 'declared' => null, 'row' => $rowIndex, 'criteria' => []];
                    $currentGroup = 0;
                    $warnings[] = $this->warn($rowIndex, $code, 'Chưa có dòng Nhóm trước dòng này, hệ thống tạo nhóm tạm để giữ dữ liệu. Hãy đổi tên hoặc chuyển nhóm.');
                }

                if ($level === 'criterion') {
                    $groups[$currentGroup]['criteria'][] = ['code' => $code, 'name' => $name, 'declared' => $score, 'row' => $rowIndex, 'indicators' => []];
                    $currentCriterion = count($groups[$currentGroup]['criteria']) - 1;
                    $currentIndicator = null;

                    continue;
                }

                // indicator
                if ($currentCriterion === null) {
                    $groups[$currentGroup]['criteria'][] = ['code' => 'TC-IMPORT', 'name' => 'Tiêu chí chưa xác định (tạo tự động khi nhập)', 'declared' => null, 'row' => $rowIndex, 'indicators' => []];
                    $currentCriterion = count($groups[$currentGroup]['criteria']) - 1;
                    $warnings[] = $this->warn($rowIndex, $code, 'Chưa có dòng Tiêu chí trước chỉ tiêu này, hệ thống tạo tiêu chí tạm.');
                }
                if ($score === null) {
                    $warnings[] = $this->warn($rowIndex, $code, "Chỉ tiêu [{$code}] không đọc được điểm tối đa, tạm đặt 0.");
                    $score = 0.0;
                }
                $groups[$currentGroup]['criteria'][$currentCriterion]['indicators'][] = [
                    'code' => $code,
                    'name' => $name,
                    'max_score' => $score,
                    'mandatory' => $mandatory,
                    'evidence' => $evidence,
                    'row' => $rowIndex,
                ];
                $currentIndicator = [$currentGroup, $currentCriterion, count($groups[$currentGroup]['criteria'][$currentCriterion]['indicators']) - 1];
            }
        }

        if (!$seenAny || $groups === []) {
            throw new DomainException(
                'Không bóc được nhóm, tiêu chí hay chỉ tiêu nào từ tệp. Kiểm tra bảng có hàng tiêu đề Mã / Tên / Điểm tối đa.',
                'CRITERIA_IMPORT_EMPTY',
                null,
                422
            );
        }

        $groups = $this->reconcile($groups, $warnings);

        return [
            'groups' => $groups,
            'warnings' => $warnings,
            'raw_rows' => $rawRows,
            'evidence_checklist_schema' => $evidenceChecklistSchema,
        ];
    }

    /**
     * Nhận diện bảng phụ "Danh mục minh chứng" trong tệp Word để tự nạp vào `evidence_checklist_schema`.
     *
     * @param  array<int, array<int, string>>  $rows
     * @return array<int, array<string, mixed>>
     */
    private function tryParseChecklistTable(array $rows): array
    {
        $map = null;
        $headerAt = -1;
        foreach (array_slice($rows, 0, 3, true) as $i => $cells) {
            $candidate = [];
            foreach ($cells as $idx => $text) {
                $t = mb_strtolower(trim($text));
                if ($t === '') {
                    continue;
                }
                if (!isset($candidate['code']) && (str_contains($t, 'mã minh chứng') || str_contains($t, 'mã mc') || str_starts_with($t, 'mã'))) {
                    $candidate['code'] = $idx;
                } elseif (!isset($candidate['label']) && (str_contains($t, 'minh chứng') || str_contains($t, 'tên tài liệu') || str_contains($t, 'đầu mục') || str_contains($t, 'nội dung'))) {
                    $candidate['label'] = $idx;
                } elseif (!isset($candidate['mandatory']) && (str_contains($t, 'bắt buộc') || str_contains($t, 'nhóm') || str_contains($t, 'mức'))) {
                    $candidate['mandatory'] = $idx;
                } elseif (!isset($candidate['requirement']) && (str_contains($t, 'yêu cầu') || str_contains($t, 'mô tả') || str_contains($t, 'từ khóa'))) {
                    $candidate['requirement'] = $idx;
                }
            }
            if (isset($candidate['code'], $candidate['label'])) {
                $headerJoined = mb_strtolower(implode(' ', $cells));
                if (str_contains($headerJoined, 'minh chứng') || str_contains($headerJoined, 'tài liệu') || str_contains($headerJoined, 'mc_')) {
                    $map = $candidate;
                    $headerAt = $i;
                    break;
                }
            }
        }

        if ($map === null) {
            return [];
        }

        $items = [];
        $stt = 1;
        foreach ($rows as $i => $cells) {
            if ($i <= $headerAt) {
                continue;
            }
            $code = trim((string) ($cells[$map['code']] ?? ''));
            $label = trim((string) ($cells[$map['label']] ?? ''));
            if ($code === '' && $label === '') {
                continue;
            }
            $mandatoryRaw = isset($map['mandatory']) ? mb_strtolower(trim((string) ($cells[$map['mandatory']] ?? ''))) : '';
            $reqText = isset($map['requirement']) ? trim((string) ($cells[$map['requirement']] ?? '')) : '';
            $isOptional = (bool) preg_match('/(?:^|\s)(?:nhóm\s*b|group\s*b|b)(?:\s|\(|$)|khuyến\s*khích|tùy\s*chọn|optional/iu', $mandatoryRaw);

            $items[] = [
                'stt' => $stt++,
                'code' => strtoupper(preg_replace('/\s+/', '_', $code !== '' ? $code : 'MC_CUSTOM_'.$stt)),
                'label' => $label !== '' ? $label : $code,
                'mandatory_level' => $isOptional ? 'OPTIONAL' : 'REQUIRED',
                'requirement' => $reqText !== '' ? $reqText : null,
                'keywords' => array_values(array_filter([mb_strtolower($code), mb_strtolower($label)])),
            ];
        }

        return $items;
    }

    /**
     * Gộp điểm từ cấp chỉ tiêu, kiểm tra trùng mã và lệch điểm so với dòng cha.
     *
     * @param  array<int, array<string, mixed>>  $groups
     * @param  array<int, array<string, mixed>>  $warnings
     * @return array<int, array<string, mixed>>
     */
    private function reconcile(array $groups, array &$warnings): array
    {
        $total = 0.0;
        $usedGroupCodes = [];

        foreach ($groups as $gi => &$group) {
            $group['code'] = $this->uniqueCode($group['code'], $usedGroupCodes, $group['row'], $warnings);
            $groupSum = 0.0;
            $usedCriterionCodes = [];

            foreach ($group['criteria'] as $ci => &$criterion) {
                $criterion['code'] = $this->uniqueCode($criterion['code'], $usedCriterionCodes, $criterion['row'], $warnings);
                if ($criterion['indicators'] === []) {
                    if (($criterion['declared'] ?? null) !== null && $criterion['declared'] > 0) {
                        // Tiêu chí không có chỉ tiêu con: dùng chính tiêu chí làm một chỉ tiêu để không mất điểm.
                        $criterion['indicators'][] = [
                            'code' => $criterion['code'],
                            'name' => $criterion['name'],
                            'max_score' => (float) $criterion['declared'],
                            'mandatory' => false,
                            'evidence' => '',
                            'row' => $criterion['row'],
                        ];
                        $warnings[] = $this->warn($criterion['row'], $criterion['code'], "Tiêu chí [{$criterion['code']}] không có chỉ tiêu con, hệ thống tạo 1 chỉ tiêu cùng mã với điểm của tiêu chí.");
                    } else {
                        $warnings[] = $this->warn($criterion['row'], $criterion['code'], "Tiêu chí [{$criterion['code']}] không có chỉ tiêu và không có điểm, sẽ không được tạo.");
                    }
                }

                $usedIndicatorCodes = [];
                $criterionSum = 0.0;
                foreach ($criterion['indicators'] as $ii => &$indicator) {
                    $indicator['code'] = $this->uniqueCode($indicator['code'], $usedIndicatorCodes, $indicator['row'], $warnings);
                    if ($indicator['max_score'] > 100.0) {
                        $warnings[] = $this->warn($indicator['row'], $indicator['code'], "Điểm của chỉ tiêu [{$indicator['code']}] lớn hơn 100, đã đặt lại 0 để bạn nhập lại.");
                        $indicator['max_score'] = 0.0;
                    }
                    $criterionSum += $indicator['max_score'];
                }
                unset($indicator);

                if (($criterion['declared'] ?? null) !== null && $criterion['indicators'] !== []
                    && abs($criterion['declared'] - $criterionSum) > 0.001
                    && !($criterion['indicators'][0]['code'] === $criterion['code'] && count($criterion['indicators']) === 1)) {
                    $warnings[] = $this->warn($criterion['row'], $criterion['code'], sprintf(
                        'Điểm ghi ở tiêu chí [%s] là %s nhưng tổng các chỉ tiêu là %s. Hệ thống chỉ tính theo chỉ tiêu.',
                        $criterion['code'],
                        $this->fmt((float) $criterion['declared']),
                        $this->fmt($criterionSum)
                    ));
                }
                $criterion['sum'] = $criterionSum;
                $groupSum += $criterionSum;
            }
            unset($criterion);

            if (($group['declared'] ?? null) !== null && abs($group['declared'] - $groupSum) > 0.001) {
                $warnings[] = $this->warn($group['row'], $group['code'], sprintf(
                    'Điểm ghi ở nhóm [%s] là %s nhưng tổng các chỉ tiêu là %s. Hệ thống chỉ tính theo chỉ tiêu.',
                    $group['code'],
                    $this->fmt((float) $group['declared']),
                    $this->fmt($groupSum)
                ));
            }
            $group['sum'] = $groupSum;
            $total += $groupSum;
        }
        unset($group);

        if (abs($total - 100.0) > 0.001) {
            $warnings[] = $this->warn(null, null, sprintf('Tổng điểm bóc được là %s, khác 100.0đ. Cần chỉnh lại trước khi phát hành.', $this->fmt($total)));
        }

        return $groups;
    }

    // ------------------------------------------------------------------ persistence

    /**
     * @param  array<int, array<string, mixed>>  $groups
     */
    private function persistTree(CriteriaVersionModel $version, array $groups): void
    {
        foreach ($groups as $gi => $group) {
            $groupModel = CriteriaGroupModel::create([
                'id' => (string) Str::uuid(),
                'criteria_version_id' => $version->id,
                'code' => mb_substr($group['code'], 0, 100),
                'name' => mb_substr($group['name'] !== '' ? $group['name'] : $group['code'], 0, 255),
                'description' => null,
                'display_order' => $gi + 1,
            ]);

            foreach ($group['criteria'] as $ci => $criterion) {
                if ($criterion['indicators'] === []) {
                    continue;
                }
                $criterionModel = CriterionModel::create([
                    'id' => (string) Str::uuid(),
                    'criteria_group_id' => $groupModel->id,
                    'code' => mb_substr($criterion['code'], 0, 100),
                    'name' => mb_substr($criterion['name'] !== '' ? $criterion['name'] : $criterion['code'], 0, 255),
                    'description' => null,
                    'max_score' => $criterion['sum'],
                    'mandatory' => collect($criterion['indicators'])->contains(fn ($i) => $i['mandatory']),
                    'display_order' => $ci + 1,
                ]);

                foreach ($criterion['indicators'] as $ii => $indicator) {
                    IndicatorModel::create([
                        'id' => (string) Str::uuid(),
                        'criterion_id' => $criterionModel->id,
                        'code' => mb_substr($indicator['code'], 0, 100),
                        'name' => mb_substr($indicator['name'] !== '' ? $indicator['name'] : $indicator['code'], 0, 255),
                        'description' => null,
                        'max_score' => $indicator['max_score'],
                        'mandatory' => $indicator['mandatory'],
                        'evidence_requirement' => $indicator['evidence'] !== '' ? ['description' => $indicator['evidence']] : null,
                        'display_order' => $ii + 1,
                    ]);
                }
            }
        }
    }

    // ------------------------------------------------------------------ helpers

    /**
     * Tìm cột Mã / Tên / Mô tả minh chứng / Điểm tối đa trong 3 hàng đầu của bảng.
     *
     * @param  array<int, array<int, string>>  $rows
     * @return array{0: array<string, int>|null, 1: int}
     */
    private function detectColumns(array $rows): array
    {
        foreach (array_slice($rows, 0, 3, true) as $i => $cells) {
            $map = [];
            foreach ($cells as $idx => $text) {
                $t = mb_strtolower(trim($text));
                if ($t === '') {
                    continue;
                }
                if (!isset($map['score']) && str_contains($t, 'điểm')) {
                    $map['score'] = $idx;
                } elseif (!isset($map['evidence']) && (str_contains($t, 'minh chứng') || str_contains($t, 'mô tả'))) {
                    $map['evidence'] = $idx;
                } elseif (!isset($map['code']) && (str_starts_with($t, 'mã') || str_starts_with($t, 'stt') || str_starts_with($t, 'ký hiệu'))) {
                    $map['code'] = $idx;
                } elseif (!isset($map['name']) && (str_contains($t, 'tên') || str_contains($t, 'nội dung') || str_contains($t, 'chỉ tiêu') || str_contains($t, 'tiêu chí'))) {
                    $map['name'] = $idx;
                }
            }
            if (isset($map['code'], $map['name'], $map['score'])) {
                return [$map, $i];
            }
        }

        return [null, -1];
    }

    /** @return array{0: string, 1: string, 2: string} [level, code, name] */
    private function classify(string $code, string $name): array
    {
        // Dòng Nhóm có thể ghi "PHẦN A" / "NHÓM A" / "I." ngay ở cột mã hoặc đầu cột tên.
        $stripped = preg_replace('/^(PHẦN|PHAN|NHÓM|NHOM)\s+/iu', '', $code) ?? $code;
        $hadGroupWord = $stripped !== $code;
        $code = $stripped;

        if ($code === '' && preg_match('/^(?:PHẦN|NHÓM)\s+([A-ZĐIVX0-9]+)\s*[.:\-–]?\s*(.*)$/iu', $name, $m)) {
            return ['group', strtoupper($m[1]), trim($m[2]) !== '' ? trim($m[2]) : $name];
        }
        if ($code === '') {
            return ['continuation', '', $name];
        }

        $normalized = preg_replace('/^TC[\s\-_.]*/iu', '', $code) ?? $code;
        $normalized = trim($normalized, " .\t");
        if ($normalized === '') {
            return ['continuation', '', $name];
        }
        $depth = count(array_filter(explode('.', $normalized), fn ($s) => $s !== ''));

        if ($hadGroupWord || $depth === 1) {
            return ['group', $code, $name];
        }

        return [$depth === 2 ? 'criterion' : 'indicator', $code, $name];
    }

    private function cellText(Cell $cell): string
    {
        $parts = [];
        foreach ($cell->getElements() as $element) {
            $parts[] = $this->elementText($element);
        }

        return $this->normalizeSpace(implode(' ', $parts));
    }

    private function elementText(AbstractElement $element): string
    {
        if ($element instanceof Table) {
            return '';
        }
        if (method_exists($element, 'getTextObject')) {
            $textObject = $element->getTextObject();

            return $textObject !== null && method_exists($textObject, 'getText') ? (string) $textObject->getText() : '';
        }
        if (method_exists($element, 'getElements')) {
            $parts = [];
            foreach ($element->getElements() as $child) {
                if ($child instanceof AbstractElement) {
                    $parts[] = $this->elementText($child);
                }
            }

            return implode('', $parts);
        }
        if (method_exists($element, 'getText')) {
            $text = $element->getText();

            return is_string($text) ? $text : '';
        }

        return '';
    }

    private function normalizeSpace(string $text): string
    {
        $decoded = html_entity_decode($text, ENT_QUOTES | ENT_XML1, 'UTF-8');

        return trim((string) preg_replace('/\s+/u', ' ', $decoded));
    }

    private function cleanCode(string $code): string
    {
        $code = (string) preg_replace('/\(\s*\*\s*\)/u', '', $code);

        return trim($this->normalizeSpace($code), ' :;,');
    }

    private function cleanName(string $name): string
    {
        $name = (string) preg_replace('/\(\s*\*\s*\)/u', '', $name);

        return $this->normalizeSpace($name);
    }

    private function parseScore(string $raw): ?float
    {
        if ($raw === '' || !preg_match('/\d+(?:[.,]\d+)?/', $raw, $m)) {
            return null;
        }

        return (float) str_replace(',', '.', $m[0]);
    }

    /**
     * @param  array<int, string>  $used
     * @param  array<int, array<string, mixed>>  $warnings
     */
    private function uniqueCode(string $code, array &$used, int $row, array &$warnings): string
    {
        $base = $code !== '' ? $code : 'MA-TAM';
        $candidate = $base;
        $n = 2;
        while (in_array(mb_strtolower($candidate), $used, true)) {
            $candidate = $base.'-'.$n++;
        }
        if ($candidate !== $base) {
            $warnings[] = $this->warn($row, $candidate, "Mã [{$base}] bị trùng, đã đổi thành [{$candidate}].");
        }
        $used[] = mb_strtolower($candidate);

        return $candidate;
    }

    /** @return array<string, mixed> */
    private function warn(?int $row, ?string $code, string $message): array
    {
        return ['row' => $row, 'code' => $code, 'level' => 'WARNING', 'message' => $message];
    }

    private function fmt(float $n): string
    {
        return number_format($n, 1, '.', '');
    }
}
