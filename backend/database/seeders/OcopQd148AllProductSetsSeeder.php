<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaFrameworkModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaGroupModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriteriaVersionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\CriterionModel;
use Modules\Ocop\Criteria\Infrastructure\Persistence\Models\IndicatorModel;

/**
 * Nạp 25 bộ sản phẩm còn lại (SP02..SP26) trích xuất trực tiếp từ tệp PDF ký số
 * Phụ lục III Quyết định 148/QĐ-TTg ngày 24/02/2023 (`docs/Thong-tin-ve-cach-danh-gia-OCOP-148-ttg.signed.pdf`)
 * vào Bộ tiêu chí tổng thể `OCOP-QD148-2023` (cùng với `SP01` từ `OcopSweetPalermoCriteriaSeeder`).
 *
 * Nguyên tắc trung thực dữ liệu:
 * - Bộ nào cộng đúng 100.0đ (22/25 bộ) -> trạng thái `PUBLISHED`.
 * - Bộ nào bản scan PDF gốc có chênh lệch cộng in (SP11=97đ, SP12=97đ, SP13=98đ) ->
 *   GIỮ NGUYÊN SỐ ĐIỂM TRÍCH XUẤT ở trạng thái `DRAFT` kèm ghi chú rõ trong `source_reference`
 *   để cán bộ quản trị tự đối chiếu và hoàn thiện trước khi phát hành, tuyệt đối không tự bịa điểm.
 */
class OcopQd148AllProductSetsSeeder extends Seeder
{
    public const FRAMEWORK_CODE = 'OCOP-QD148-2023';

    public const DATA_FILE = 'seeders/data/ocop_qd148_product_sets.json';

    public function run(): void
    {
        $jsonPath = database_path(self::DATA_FILE);
        if (!is_file($jsonPath)) {
            $this->command?->warn("Không tìm thấy tệp dữ liệu {$jsonPath}, bỏ qua nạp SP02–SP26.");

            return;
        }

        $sets = json_decode((string) file_get_contents($jsonPath), true);
        if (!is_array($sets) || empty($sets)) {
            $this->command?->warn('Tệp dữ liệu ocop_qd148_product_sets.json rỗng hoặc không hợp lệ.');

            return;
        }

        $framework = CriteriaFrameworkModel::firstOrCreate(
            ['code' => self::FRAMEWORK_CODE],
            [
                'id' => (string) Str::uuid(),
                'name' => 'Bộ tiêu chí Quốc gia OCOP theo QĐ 148/QĐ-TTg (2023)',
                'legal_document_number' => '148/QĐ-TTg',
                'description' => 'Bộ tiêu chí và quy trình đánh giá, phân hạng sản phẩm Chương trình Mỗi xã một sản phẩm (OCOP)',
                'effective_from' => '2023-02-24',
                'effective_to' => '2025-07-05',
                'status' => 'PUBLISHED',
            ]
        );

        $publishedCount = 0;
        $draftCount = 0;

        foreach ($sets as $set) {
            $groupCode = strtoupper(trim((string) ($set['product_group_code'] ?? '')));
            if ($groupCode === '') {
                continue;
            }

            $versionCode = "OCOP-QD148-2023-{$groupCode}";
            $existing = CriteriaVersionModel::where('version_code', $versionCode)->first();
            if ($existing) {
                if (empty($existing->framework_id) || empty($existing->product_group_code)) {
                    $existing->update([
                        'framework_id' => $existing->framework_id ?: $framework->id,
                        'product_group_code' => $existing->product_group_code ?: $groupCode,
                    ]);
                }

                if ($existing->status === 'PUBLISHED') {
                    $publishedCount++;
                } else {
                    $draftCount++;
                }

                continue;
            }

            $totalScore = $this->calculateSetTotal($set);
            $isExact100 = abs($totalScore - 100.0) <= 0.001;
            $status = $isExact100 ? 'PUBLISHED' : 'DRAFT';

            $sourceReference = [
                'legal_basis' => 'Quyết định số 148/QĐ-TTg ngày 24/02/2023 của Thủ tướng Chính phủ (Phụ lục III)',
                'source_document' => 'docs/Thong-tin-ve-cach-danh-gia-OCOP-148-ttg.signed.pdf',
                'product_group_code' => $groupCode,
                'category_subtitle' => (string) ($set['category_subtitle'] ?? ''),
                'extracted_total_score' => $totalScore,
            ];
            if (!$isExact100) {
                $sourceReference['verification_note'] = "Bản scan PDF gốc QĐ 148/QĐ-TTg có chênh lệch cộng in tại Phần C (tổng chi tiết = {$totalScore}đ / ghi tổng 100đ). Giữ ở trạng thái DRAFT để cán bộ đối chiếu và cập nhật đủ 100.0đ trước khi phát hành.";
            }

            DB::transaction(function () use ($set, $framework, $groupCode, $versionCode, $status, $sourceReference) {
                $version = CriteriaVersionModel::create([
                    'id' => (string) Str::uuid(),
                    'framework_id' => $framework->id,
                    'product_group_code' => $groupCode,
                    'version_code' => $versionCode,
                    'name' => (string) ($set['name'] ?? "Bộ tiêu chí {$groupCode}"),
                    'effective_from' => '2023-02-24',
                    'effective_to' => '2025-07-05',
                    'source_reference' => $sourceReference,
                    'status' => $status,
                ]);

                $gOrder = 1;
                foreach ($set['groups'] ?? [] as $group) {
                    $groupModel = CriteriaGroupModel::create([
                        'id' => (string) Str::uuid(),
                        'criteria_version_id' => $version->id,
                        'code' => (string) $group['code'],
                        'name' => (string) $group['name'],
                        'description' => null,
                        'display_order' => $gOrder++,
                    ]);

                    $cOrder = 1;
                    foreach ($group['criteria'] ?? [] as $criterion) {
                        $critModel = CriterionModel::create([
                            'id' => (string) Str::uuid(),
                            'criteria_group_id' => $groupModel->id,
                            'code' => (string) $criterion['code'],
                            'name' => (string) $criterion['name'],
                            'description' => null,
                            'max_score' => (float) ($criterion['declared_max_score'] ?? 0),
                            'mandatory' => collect($criterion['indicators'] ?? [])->contains(fn ($i) => !empty($i['mandatory'])),
                            'display_order' => $cOrder++,
                        ]);

                        $iOrder = 1;
                        foreach ($criterion['indicators'] ?? [] as $indicator) {
                            IndicatorModel::create([
                                'id' => (string) Str::uuid(),
                                'criterion_id' => $critModel->id,
                                'code' => (string) $indicator['code'],
                                'name' => (string) $indicator['name'],
                                'description' => ($indicator['description'] ?? '') !== '' ? (string) $indicator['description'] : null,
                                'max_score' => (float) ($indicator['max_score'] ?? 0),
                                'mandatory' => (bool) ($indicator['mandatory'] ?? false),
                                'scoring_options' => !empty($indicator['scoring_options']) ? $indicator['scoring_options'] : null,
                                'display_order' => $iOrder++,
                            ]);
                        }
                    }
                }
            });

            if ($status === 'PUBLISHED') {
                $publishedCount++;
            } else {
                $draftCount++;
            }
        }

        $this->command?->info("Đã nạp bộ tiêu chí QĐ 148/QĐ-TTg (SP02–SP26): {$publishedCount} PUBLISHED (100.0đ), {$draftCount} DRAFT (cần rà soát điểm in gốc).");
    }

    /** @param  array<string, mixed>  $set */
    private function calculateSetTotal(array $set): float
    {
        $total = 0.0;
        foreach ($set['groups'] ?? [] as $group) {
            foreach ($group['criteria'] ?? [] as $criterion) {
                foreach ($criterion['indicators'] ?? [] as $indicator) {
                    $total += (float) ($indicator['max_score'] ?? 0);
                }
            }
        }

        return round($total, 2);
    }
}
