<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideActiveIngredientModel;
use Modules\Agriculture\Infrastructure\Persistence\Models\PesticideCatalogVersionModel;

/**
 * Bổ sung danh mục thuốc BVTV chuẩn VietGAP phổ biến vào Kho Vật tư HTX (idempotent, không xóa dữ liệu).
 * Mọi mã thuốc đều liên kết trực tiếp với hoạt chất ALLOWED trong Kho Tri thức Nông dược (TT75-2025-BNNMT)
 * và có tên gọi, công dụng, liều pha rõ ràng bằng tiếng Việt để nông dân dễ chọn không băn khoăn.
 */
class AgrochemicalWarehouseCatalogSeeder extends Seeder
{
    public function run(): void
    {
        if (!Schema::hasTable('materials') || !Schema::hasTable('cooperatives')) {
            return;
        }

        $coop = DB::table('cooperatives')->where('cooperative_code', 'HTX-TANTIEN-01')->first()
            ?? DB::table('cooperatives')->orderBy('created_at')->first();

        if (!$coop) {
            return;
        }

        $coopId = $coop->id;
        $warehouse = DB::table('warehouses')
            ->where('cooperative_id', $coopId)
            ->where('warehouse_code', 'KHO-TT-01')
            ->first()
            ?? DB::table('warehouses')->where('cooperative_id', $coopId)->first();

        if (!$warehouse) {
            return;
        }

        $warehouseId = $warehouse->id;
        $warehouseName = $warehouse->name;
        $now = now();

        $thuKhoId = DB::table('users')->where('username', 'thukho01')->value('id')
            ?? DB::table('users')->where('cooperative_id', $coopId)->value('id');
        $giamDocId = DB::table('users')->where('username', 'giamdoc01')->value('id')
            ?? $thuKhoId;

        // Nạp bản đồ hoạt chất ALLOWED hiện hành để liên kết active_ingredient_id chuẩn
        $publishedVersion = Schema::hasTable('pesticide_catalog_versions')
            ? PesticideCatalogVersionModel::where('status', 'PUBLISHED')->orderByDesc('effective_from')->first()
            : null;

        $ingredientsByNorm = [];
        if ($publishedVersion && Schema::hasTable('pesticide_active_ingredients')) {
            $allIngs = PesticideActiveIngredientModel::where('catalog_version_id', $publishedVersion->id)
                ->where('regulatory_status', 'ALLOWED')
                ->get();

            foreach ($allIngs as $ing) {
                $ingredientsByNorm[mb_strtolower(trim($ing->canonical_name))] = $ing;
                $ingredientsByNorm[mb_strtolower(trim($ing->normalized_name))] = $ing;
            }
        }

        // 1. Làm giàu mô tả dễ hiểu & phân nhóm công dụng cho các vật tư đã có trong kho (không đổi SKU/tên cũ)
        $existingEnrichments = [
            'MAT-BVTV-01' => [
                'usage_group' => 'BIO_MICROBIAL',
                'farmer_usage_hint' => 'Phòng trừ bọ trĩ, rầy mềm, nhện non bằng tinh dầu Neem sinh học (tránh pha chung Lưu huỳnh & Gốc Đồng)',
                'pest_targets' => ['Bọ trĩ (Thrips)', 'Rầy mềm / Rệp muội', 'Nhện đỏ'],
            ],
            'MAT-BVTV-02' => [
                'usage_group' => 'BIO_MICROBIAL',
                'farmer_usage_hint' => 'Nấm đối kháng ngừa lở cổ rễ, thối rễ, nấm đất (tuyệt đối không trộn thuốc trừ nấm hóa học hoặc Gốc Đồng)',
                'pest_targets' => ['Lở cổ rễ / Nấm rễ'],
            ],
            'MAT-BVTV-03' => [
                'usage_group' => 'BIO_MICROBIAL',
                'farmer_usage_hint' => 'Nấm sinh học diệt sâu tơ, rầy mềm, bọ phấn trắng an toàn nhà màng (không pha chung thuốc nấm hóa học)',
                'pest_targets' => ['Sâu xanh / Sâu tơ', 'Rầy mềm / Rệp muội', 'Bọ phấn trắng'],
            ],
            'MAT-PHAN-02' => [
                'usage_group' => 'FOLIAR_NUTRIENT',
                'farmer_usage_hint' => 'Phân Canxi hòa tan chống thối đít trái ớt chuông (không pha chung phân giàu Lân/Sulfate vì gây kết tủa trắng)',
                'pest_targets' => ['Chống thối đít trái / Bổ sung Canxi'],
            ],
            'MAT-PHAN-03' => [
                'usage_group' => 'FOLIAR_NUTRIENT',
                'farmer_usage_hint' => 'Chiết xuất rong biển kích rễ, phục hồi cây sau nắng nóng hoặc sau thu hoạch',
                'pest_targets' => ['Kích rễ / Giảm sốc nhiệt'],
            ],
            'MAT-PHAN-05' => [
                'usage_group' => 'FOLIAR_NUTRIENT',
                'farmer_usage_hint' => 'Phân Kali hòa tan nuôi trái lớn, lên màu đẹp, tăng độ ngọt Brix (không pha chung Canxi)',
                'pest_targets' => ['Nuôi trái / Tăng độ ngọt Brix'],
            ],
        ];

        foreach ($existingEnrichments as $sku => $meta) {
            $existing = DB::table('materials')
                ->where('cooperative_id', $coopId)
                ->where('sku', $sku)
                ->first();
            if (!$existing) {
                continue;
            }
            $safety = json_decode($existing->safety_information ?: '[]', true);
            if (!is_array($safety)) {
                $safety = [];
            }
            $safety['usage_group'] = $meta['usage_group'];
            $safety['farmer_usage_hint'] = $meta['farmer_usage_hint'];
            $safety['pest_targets'] = $meta['pest_targets'];

            DB::table('materials')->where('id', $existing->id)->update([
                'safety_information' => json_encode($safety, JSON_UNESCAPED_UNICODE),
                'updated_at' => $now,
            ]);
        }

        // 2. Danh sách 12 thuốc BVTV chuẩn VietGAP phổ biến bổ sung vào Kho HTX (đủ các nhóm dịch hại thực tế)
        $newPesticides = [
            // --- NHÓM SINH HỌC & VI SINH ---
            [
                'sku' => 'MAT-BVTV-05',
                'name' => 'Thuốc sâu sinh học Bt Delfin 32WG — Trị sâu xanh, sâu tơ ăn lá (Gói 100g)',
                'ingredient_key' => 'bacillus thuringiensis',
                'unit' => 'goi_100g',
                'usage_unit' => 'g',
                'conversion_factor' => 100.0,
                'usage_group' => 'BIO_MICROBIAL',
                'farmer_usage_hint' => 'Vi khuẩn sinh học Bt diệt sâu non ăn lá, an toàn cao (không pha chung thuốc kháng sinh hoặc Gốc Đồng)',
                'dosage' => 'Pha 15–20g / bình 20L nước, phun ướt đều mặt lá chiều mát',
                'pest_targets' => ['Sâu xanh / Sâu tơ'],
                'unit_price' => 95000,
                'reorder_threshold' => 15,
                'initial_qty' => 80,
                'batch_code' => 'BATCH-BT-2026-01',
                'expiry_date' => '2027-10-30',
                'supplier_name' => 'Công ty CP Chế phẩm Sinh học Nông nghiệp Đà Lạt',
            ],
            [
                'sku' => 'MAT-BVTV-06',
                'name' => 'Thuốc thảo mộc Khổ Sâm Matrine 0.5SL — Trị bọ trĩ, rầy mềm, nhện non (Chai 500ml)',
                'ingredient_key' => 'matrine',
                'unit' => 'chai_500ml',
                'usage_unit' => 'ml',
                'conversion_factor' => 500.0,
                'usage_group' => 'BIO_MICROBIAL',
                'farmer_usage_hint' => 'Chiết xuất thảo mộc tự nhiên, mùi nhẹ, cách ly ngắn 3 ngày — ưu tiên phun giai đoạn sắp thu hoạch',
                'dosage' => 'Pha 20–25ml / bình 20L nước, phun kỹ ngọn non và mặt dưới lá',
                'pest_targets' => ['Bọ trĩ (Thrips)', 'Rầy mềm / Rệp muội', 'Nhện đỏ'],
                'unit_price' => 135000,
                'reorder_threshold' => 12,
                'initial_qty' => 65,
                'batch_code' => 'BATCH-MAT-2026-01',
                'expiry_date' => '2027-09-15',
                'supplier_name' => 'Công ty TNHH Nông dược Thảo mộc Xanh',
            ],
            [
                'sku' => 'MAT-BVTV-07',
                'name' => 'Chế phẩm kích kháng Nano Chitosan 2SL — Tăng sức đề kháng nấm bệnh (Chai 1L)',
                'ingredient_key' => 'chitosan (oligochitosan)',
                'unit' => 'chai_1L',
                'usage_unit' => 'ml',
                'conversion_factor' => 1000.0,
                'usage_group' => 'BIO_MICROBIAL',
                'farmer_usage_hint' => 'Chế phẩm sinh học tạo lớp áo bảo vệ lá, không cần cách ly (0 ngày), dễ phối hợp nhiều thuốc sinh học',
                'dosage' => 'Pha 25–30ml / bình 20L nước, phun phòng định kỳ 7–10 ngày/lần',
                'pest_targets' => ['Bệnh phấn trắng', 'Bệnh thán thư', 'Đốm lá vi khuẩn'],
                'unit_price' => 185000,
                'reorder_threshold' => 10,
                'initial_qty' => 55,
                'batch_code' => 'BATCH-CHI-2026-01',
                'expiry_date' => '2028-02-28',
                'supplier_name' => 'Viện Công nghệ Sinh học Ứng dụng Lâm Đồng',
            ],

            // --- NHÓM ĐẶC TRỊ SÂU, BỌ TRĨ, NHỆN ĐỎ ---
            [
                'sku' => 'MAT-BVTV-08',
                'name' => 'Radiant 60SC (Spinetoram) — Đặc trị Bọ trĩ, Dòi đục lá (Chai 100ml)',
                'ingredient_key' => 'spinetoram',
                'unit' => 'chai_100ml',
                'usage_unit' => 'ml',
                'conversion_factor' => 100.0,
                'usage_group' => 'INSECTICIDE',
                'farmer_usage_hint' => 'Thuốc nguồn gốc lên men sinh học đặc trị bọ trĩ kháng thuốc trên ớt chuông, cách ly ngắn 3 ngày',
                'dosage' => 'Pha 12–15ml / bình 20L nước, phun luân phiên nhóm IRAC 5',
                'pest_targets' => ['Bọ trĩ (Thrips)', 'Sâu xanh / Sâu tơ'],
                'unit_price' => 240000,
                'reorder_threshold' => 15,
                'initial_qty' => 70,
                'batch_code' => 'BATCH-RAD-2026-01',
                'expiry_date' => '2027-11-30',
                'supplier_name' => 'Corteva Agriscience Việt Nam — CN Tây Nguyên',
            ],
            [
                'sku' => 'MAT-BVTV-09',
                'name' => 'Proclaim 5WG (Emamectin) — Đặc trị Sâu xanh đục quả, Sâu cuốn lá (Gói 100g)',
                'ingredient_key' => 'emamectin benzoate',
                'unit' => 'goi_100g',
                'usage_unit' => 'g',
                'conversion_factor' => 100.0,
                'usage_group' => 'INSECTICIDE',
                'farmer_usage_hint' => 'Dạng cốm mát cây đặc trị sâu đục quả ớt, cách ly 5 ngày (không pha chung với Abamectin vì trùng nhóm IRAC 6)',
                'dosage' => 'Pha 5–8g / bình 20L nước, hòa tan cốm trước khi đổ các thuốc lỏng',
                'pest_targets' => ['Sâu xanh / Sâu tơ'],
                'unit_price' => 165000,
                'reorder_threshold' => 12,
                'initial_qty' => 60,
                'batch_code' => 'BATCH-EMA-2026-01',
                'expiry_date' => '2027-12-15',
                'supplier_name' => 'Syngenta Việt Nam — Đại lý cấp 1 Đà Lạt',
            ],
            [
                'sku' => 'MAT-BVTV-10',
                'name' => 'Forbidmite 22.9SC (Spiromesifen) — Đặc trị Nhện đỏ, Nhện trắng, Bọ phấn (Chai 240ml)',
                'ingredient_key' => 'spiromesifen',
                'unit' => 'chai_240ml',
                'usage_unit' => 'ml',
                'conversion_factor' => 240.0,
                'usage_group' => 'INSECTICIDE',
                'farmer_usage_hint' => 'Đặc trị nhện đỏ & bọ phấn trong nhà màng, diệt cả trứng và nhện trưởng thành, cách ly 7 ngày',
                'dosage' => 'Pha 15–20ml / bình 20L nước, phun kỹ mặt dưới lá nơi nhện trú ẩn',
                'pest_targets' => ['Nhện đỏ', 'Bọ phấn trắng'],
                'unit_price' => 295000,
                'reorder_threshold' => 10,
                'initial_qty' => 45,
                'batch_code' => 'BATCH-SPI-2026-01',
                'expiry_date' => '2027-10-20',
                'supplier_name' => 'Bayer CropScience Việt Nam — CN Lâm Đồng',
            ],
            [
                'sku' => 'MAT-BVTV-11',
                'name' => 'Dầu khoáng SK Enspray 99EC — Trị nhện đỏ, rệp sáp, tăng bám dính (Chai 1L)',
                'ingredient_key' => 'dầu khoáng nông nghiệp (petroleum oil)',
                'unit' => 'chai_1L',
                'usage_unit' => 'ml',
                'conversion_factor' => 1000.0,
                'usage_group' => 'INSECTICIDE',
                'farmer_usage_hint' => 'Dầu khoáng vật lý ngạt thở nhện & rệp (TUYỆT ĐỐI không pha chung hoặc phun gần Lưu huỳnh, Gốc Đồng dưới 14 ngày)',
                'dosage' => 'Pha 50–80ml / bình 20L nước, chỉ phun vào chiều mát tránh cháy lá',
                'pest_targets' => ['Nhện đỏ', 'Rầy mềm / Rệp muội', 'Bọ phấn trắng'],
                'unit_price' => 175000,
                'reorder_threshold' => 12,
                'initial_qty' => 50,
                'batch_code' => 'BATCH-OIL-2026-01',
                'expiry_date' => '2028-05-30',
                'supplier_name' => 'Công ty CP Vật tư Bảo vệ Thực vật Sài Gòn (SPC)',
            ],

            // --- NHÓM ĐẶC TRỊ BỆNH NẤM & VI KHUẨN ---
            [
                'sku' => 'MAT-BVTV-12',
                'name' => 'Amistar 250SC (Azoxystrobin) — Trị thán thư, phấn trắng, đốm lá (Chai 250ml)',
                'ingredient_key' => 'azoxystrobin',
                'unit' => 'chai_250ml',
                'usage_unit' => 'ml',
                'conversion_factor' => 250.0,
                'usage_group' => 'FUNGICIDE',
                'farmer_usage_hint' => 'Thuốc nấm nội hấp phổ rộng trị thán thư nổ trái & phấn trắng, cách ly 7 ngày (không trộn nấm Trichoderma/Metarhizium)',
                'dosage' => 'Pha 15–20ml / bình 20L nước, phun sớm khi bệnh mới chớm xuất hiện',
                'pest_targets' => ['Bệnh thán thư', 'Bệnh phấn trắng'],
                'unit_price' => 310000,
                'reorder_threshold' => 10,
                'initial_qty' => 50,
                'batch_code' => 'BATCH-AZO-2026-01',
                'expiry_date' => '2027-11-15',
                'supplier_name' => 'Syngenta Việt Nam — Đại lý cấp 1 Đà Lạt',
            ],
            [
                'sku' => 'MAT-BVTV-13',
                'name' => 'Kocide 53.8WG (Gốc Đồng) — Trị đốm lá vi khuẩn, thối nhũn, thán thư (Gói 500g)',
                'ingredient_key' => 'copper hydroxide / copper oxychloride (gốc đồng)',
                'unit' => 'goi_500g',
                'usage_unit' => 'g',
                'conversion_factor' => 500.0,
                'usage_group' => 'FUNGICIDE',
                'farmer_usage_hint' => 'Thuốc gốc đồng sát khuẩn mạnh trị đốm lá vi khuẩn mùa mưa, cách ly 7 ngày (KHÔNG pha với Dầu khoáng, Neem, Trichoderma, Bt)',
                'dosage' => 'Pha 30–40g / bình 20L nước, nên phun đơn lẻ để tránh phản ứng kiềm',
                'pest_targets' => ['Đốm lá vi khuẩn', 'Bệnh thán thư'],
                'unit_price' => 155000,
                'reorder_threshold' => 12,
                'initial_qty' => 65,
                'batch_code' => 'BATCH-COP-2026-01',
                'expiry_date' => '2028-03-31',
                'supplier_name' => 'Công ty TNHH Hóa nông Hợp Trí — CN Lâm Đồng',
            ],
            [
                'sku' => 'MAT-BVTV-14',
                'name' => 'Kumulus 80DF (Lưu huỳnh) — Đặc trị bệnh phấn trắng, nhện đỏ (Gói 1kg)',
                'ingredient_key' => 'sulfur (lưu huỳnh)',
                'unit' => 'goi_1kg',
                'usage_unit' => 'g',
                'conversion_factor' => 1000.0,
                'usage_group' => 'FUNGICIDE',
                'farmer_usage_hint' => 'Đặc trị phấn trắng lá ớt chuông nhà màng, cách ly 7 ngày (CẤM pha chung hoặc phun gần Dầu khoáng/Neem trong 14 ngày)',
                'dosage' => 'Pha 40–50g / bình 20L nước, phun chiều mát tránh nắng gắt trên 32°C',
                'pest_targets' => ['Bệnh phấn trắng', 'Nhện đỏ'],
                'unit_price' => 140000,
                'reorder_threshold' => 12,
                'initial_qty' => 60,
                'batch_code' => 'BATCH-SUL-2026-01',
                'expiry_date' => '2028-04-30',
                'supplier_name' => 'BASF Nông nghiệp Việt Nam — CN Đà Lạt',
            ],
            [
                'sku' => 'MAT-BVTV-15',
                'name' => 'Mancozeb 80WP (Dithane) — Phòng trừ nấm sương mai, thán thư, thối trái (Gói 1kg)',
                'ingredient_key' => 'mancozeb',
                'unit' => 'goi_1kg',
                'usage_unit' => 'g',
                'conversion_factor' => 1000.0,
                'usage_group' => 'FUNGICIDE',
                'farmer_usage_hint' => 'Thuốc trừ nấm tiếp xúc phổ rộng, lưu ý thời gian cách ly DÀI 14 ngày trước khi thu hoạch',
                'dosage' => 'Pha 40–50g / bình 20L nước (dạng bột WP nên hòa tan trước theo thứ tự W-A-L-E-S)',
                'pest_targets' => ['Bệnh thán thư', 'Lở cổ rễ / Nấm rễ'],
                'unit_price' => 160000,
                'reorder_threshold' => 10,
                'initial_qty' => 55,
                'batch_code' => 'BATCH-MAN-2026-01',
                'expiry_date' => '2027-12-31',
                'supplier_name' => 'Công ty CP Nông dược HAI — CN Lâm Đồng',
            ],
            [
                'sku' => 'MAT-BVTV-16',
                'name' => 'Kasumin 2SL (Kasugamycin) — Đặc trị đốm lá vi khuẩn, thối nhũn (Chai 500ml)',
                'ingredient_key' => 'kasugamycin',
                'unit' => 'chai_500ml',
                'usage_unit' => 'ml',
                'conversion_factor' => 500.0,
                'usage_group' => 'FUNGICIDE',
                'farmer_usage_hint' => 'Kháng sinh thực vật đặc trị vi khuẩn gây đốm lá/thối trái, cách ly 7 ngày (không trộn vi sinh Bt)',
                'dosage' => 'Pha 35–40ml / bình 20L nước, phun sớm sau mưa hoặc khi ẩm độ nhà màng cao',
                'pest_targets' => ['Đốm lá vi khuẩn'],
                'unit_price' => 145000,
                'reorder_threshold' => 12,
                'initial_qty' => 60,
                'batch_code' => 'BATCH-KAS-2026-01',
                'expiry_date' => '2027-09-30',
                'supplier_name' => 'Công ty TNHH Hokko Chemical — Đại lý Đà Lạt',
            ],
        ];

        $receiptNumber = 'PNK-2026-BVTV-03';
        $receipt = DB::table('stock_receipts')
            ->where('cooperative_id', $coopId)
            ->where('receipt_number', $receiptNumber)
            ->first();
        $receiptId = $receipt?->id ?? (string) Str::uuid();

        $totalReceiptAmount = 0;
        foreach ($newPesticides as $p) {
            $totalReceiptAmount += $p['initial_qty'] * $p['unit_price'];
        }

        if (!$receipt && Schema::hasTable('stock_receipts')) {
            DB::table('stock_receipts')->insert([
                'id' => $receiptId,
                'cooperative_id' => $coopId,
                'warehouse_id' => $warehouseId,
                'receipt_number' => $receiptNumber,
                'supplier_information' => json_encode([
                    'supplier_name' => 'Trung Tâm Cung Ứng Thuốc BVTV Chuẩn VietGAP Lâm Đồng',
                    'phone' => '0263.3834567',
                    'address' => 'Số 88 Nguyên Tử Lực, Phường 8, TP. Đà Lạt',
                ], JSON_UNESCAPED_UNICODE),
                'receipt_date' => '2026-02-15',
                'status' => 'APPROVED',
                'total_amount' => $totalReceiptAmount,
                'evidence_reference' => json_encode([
                    'invoice_no' => 'HD-BVTV-2026-03',
                    'type' => 'ELECTRONIC_INVOICE',
                    'note' => 'Nhập bổ sung danh mục thuốc BVTV chuẩn VietGAP & luân phiên IRAC/FRAC đầu vụ',
                ], JSON_UNESCAPED_UNICODE),
                'kcs_inspection' => json_encode([
                    'passed' => true,
                    'inspector' => 'KCS_TRAN_KHO',
                    'circular' => 'TT75-2025-BNNMT',
                ], JSON_UNESCAPED_UNICODE),
                'created_by' => $thuKhoId,
                'approved_by' => $giamDocId,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        foreach ($newPesticides as $item) {
            $ing = $ingredientsByNorm[$item['ingredient_key']] ?? null;

            $safetyInfo = [
                'phi_days' => (int) ($ing?->default_phi_days ?? 7),
                'dosage' => $item['dosage'],
                'active_ingredient' => $ing?->canonical_name ?? Str::title($item['ingredient_key']),
                'resistance_group' => $ing?->resistance_group,
                'formulation' => $ing?->formulation,
                'compatibility_tags' => is_array($ing?->compatibility_tags) ? $ing->compatibility_tags : [],
                'recommended_dose_min' => $ing?->recommended_dose_min !== null ? (float) $ing->recommended_dose_min : null,
                'recommended_dose_max' => $ing?->recommended_dose_max !== null ? (float) $ing->recommended_dose_max : null,
                'dose_unit' => $ing?->dose_unit,
                'usage_group' => $item['usage_group'],
                'farmer_usage_hint' => $item['farmer_usage_hint'],
                'pest_targets' => $item['pest_targets'],
                'unit_price' => $item['unit_price'],
                'supplier_name' => $item['supplier_name'],
                'warehouse_name' => $warehouseName,
                'expiry_date' => $item['expiry_date'],
                'description' => "{$item['name']} — {$item['farmer_usage_hint']}",
            ];

            $existingMat = DB::table('materials')
                ->where('cooperative_id', $coopId)
                ->where('sku', $item['sku'])
                ->first();

            if ($existingMat) {
                $materialId = $existingMat->id;
                DB::table('materials')->where('id', $materialId)->update([
                    'name' => $item['name'],
                    'category' => 'PESTICIDE',
                    'unit' => $item['unit'],
                    'usage_unit' => $item['usage_unit'],
                    'conversion_factor' => $item['conversion_factor'],
                    'account_code' => '1521',
                    'is_durable_tool' => false,
                    'reorder_threshold' => $item['reorder_threshold'],
                    'active_ingredient_id' => $ing?->id ?? $existingMat->active_ingredient_id,
                    'regulatory_status' => 'COMPLIANT',
                    'safety_information' => json_encode($safetyInfo, JSON_UNESCAPED_UNICODE),
                    'status' => 'ACTIVE',
                    'updated_at' => $now,
                ]);
            } else {
                $materialId = (string) Str::uuid();
                DB::table('materials')->insert([
                    'id' => $materialId,
                    'cooperative_id' => $coopId,
                    'sku' => $item['sku'],
                    'name' => $item['name'],
                    'category' => 'PESTICIDE',
                    'unit' => $item['unit'],
                    'usage_unit' => $item['usage_unit'],
                    'conversion_factor' => $item['conversion_factor'],
                    'account_code' => '1521',
                    'is_durable_tool' => false,
                    'reorder_threshold' => $item['reorder_threshold'],
                    'active_ingredient_id' => $ing?->id,
                    'regulatory_status' => 'COMPLIANT',
                    'safety_information' => json_encode($safetyInfo, JSON_UNESCAPED_UNICODE),
                    'status' => 'ACTIVE',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            // Tạo dòng phiếu nhập & Lô hàng FEFO nếu vật tư chưa có phiếu nhập nào
            if (Schema::hasTable('stock_receipt_lines') && Schema::hasTable('material_batches')) {
                $hasLine = DB::table('stock_receipt_lines')->where('material_id', $materialId)->exists();
                if (!$hasLine) {
                    $lineId = (string) Str::uuid();
                    DB::table('stock_receipt_lines')->insert([
                        'id' => $lineId,
                        'stock_receipt_id' => $receiptId,
                        'material_id' => $materialId,
                        'quantity' => $item['initial_qty'],
                        'unit_price' => $item['unit_price'],
                        'batch_code' => $item['batch_code'],
                        'expiry_date' => $item['expiry_date'],
                        'line_amount' => $item['initial_qty'] * $item['unit_price'],
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);

                    DB::table('material_batches')->insert([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $coopId,
                        'warehouse_id' => $warehouseId,
                        'material_id' => $materialId,
                        'stock_receipt_line_id' => $lineId,
                        'batch_number' => $item['batch_code'],
                        'quantity' => $item['initial_qty'],
                        'initial_quantity' => $item['initial_qty'],
                        'unit_cost' => $item['unit_price'],
                        'manufactured_at' => '2026-01-15',
                        'expired_at' => $item['expiry_date'],
                        'status' => 'ACTIVE',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }
        }

        // 3. Seed 3 Công thức Phối trộn chuẩn mẫu của HTX (idempotent)
        if (Schema::hasTable('tank_mix_recipes')) {
            $officerId = DB::table('users')->where('username', 'canbo_nongnghiep01')->value('id') ?? $giamDocId;
            $versionCode = $publishedVersion?->version_code ?? 'TT75-2025-BNNMT';

            $matBySku = DB::table('materials')
                ->where('cooperative_id', $coopId)
                ->whereIn('sku', ['MAT-BVTV-02', 'MAT-BVTV-05', 'MAT-BVTV-06', 'MAT-BVTV-07', 'MAT-BVTV-08'])
                ->get()
                ->keyBy('sku');

            $buildItem = static function (string $sku, float $qty, string $unit, string $fallbackName, string $fallbackActive, int $phi, string $form, string $cat, ?string $resGroup, array $tags) use ($matBySku): array {
                $m = $matBySku[$sku] ?? null;

                return [
                    'source' => $m ? 'WAREHOUSE' : 'CATALOG',
                    'material_id' => $m?->id,
                    'material_name' => $m?->name ?? $fallbackName,
                    'active_ingredient' => $fallbackActive,
                    'quantity_applied' => $qty,
                    'unit' => $unit,
                    'phi_days' => $phi,
                    'formulation' => $form,
                    'category' => $cat,
                    'resistance_group' => $resGroup,
                    'compatibility_tags' => $tags,
                ];
            };

            $standardRecipes = [
                [
                    'recipe_code' => 'CT-PHA-01',
                    'name' => 'Bài pha Sinh học phòng trừ Bọ trĩ & Rầy mềm (Giai đoạn sắp thu hoạch)',
                    'target_pest' => 'Bọ trĩ (Thrips)',
                    'crop_name' => 'Ớt chuông Sweet Palermo',
                    'tank_capacity_liters' => 20.0,
                    'overall_severity' => 'SAFE',
                    'max_phi_days' => 3,
                    'notes' => 'Ưu tiên dùng trước thu hoạch 5–7 ngày để đảm bảo dư lượng bằng 0. Phun ướt đều mặt dưới lá vào chiều mát sau 16h.',
                    'items' => [
                        $buildItem('MAT-BVTV-06', 25, 'ml', 'Matrine', 'Matrine', 3, 'SL', 'BIO', 'IRAC UNB', ['BIO_BOTANICAL']),
                        $buildItem('MAT-BVTV-07', 30, 'ml', 'Chitosan (Oligochitosan)', 'Chitosan (Oligochitosan)', 0, 'SL', 'BIO', 'FRAC P06', ['BIO_ELICITOR']),
                    ],
                ],
                [
                    'recipe_code' => 'CT-PHA-02',
                    'name' => 'Bài pha Đặc trị Bọ trĩ kháng thuốc + Tăng đề kháng lá nhà màng',
                    'target_pest' => 'Bọ trĩ (Thrips)',
                    'crop_name' => 'Ớt chuông Sweet Palermo',
                    'tank_capacity_liters' => 20.0,
                    'overall_severity' => 'SAFE',
                    'max_phi_days' => 3,
                    'notes' => 'Đổ Radiant 60SC (dạng SC) trước rồi mới đổ Nano Chitosan (dạng SL) theo đúng thứ tự W-A-L-E-S. Không dùng lặp quá 2 lần liên tiếp trong vụ.',
                    'items' => [
                        $buildItem('MAT-BVTV-08', 15, 'ml', 'Spinetoram', 'Spinetoram', 3, 'SC', 'BIO', 'IRAC 5', ['BIO_FERMENT', 'CHEM_INSECTICIDE']),
                        $buildItem('MAT-BVTV-07', 25, 'ml', 'Chitosan (Oligochitosan)', 'Chitosan (Oligochitosan)', 0, 'SL', 'BIO', 'FRAC P06', ['BIO_ELICITOR']),
                    ],
                ],
                [
                    'recipe_code' => 'CT-PHA-03',
                    'name' => 'Bài pha Vi sinh ngừa Sâu xanh & Nấm rễ nhà màng (PHI 1 ngày)',
                    'target_pest' => 'Sâu xanh / Sâu tơ',
                    'crop_name' => 'Ớt chuông Sweet Palermo',
                    'tank_capacity_liters' => 20.0,
                    'overall_severity' => 'SAFE',
                    'max_phi_days' => 1,
                    'notes' => 'Tuyệt đối không pha chung thuốc trừ nấm hóa học hay Gốc Đồng. Khuấy tan kỹ từng gói bột vi sinh trong nước sạch trước khi đổ vào bình.',
                    'items' => [
                        $buildItem('MAT-BVTV-05', 20, 'g', 'Bacillus thuringiensis', 'Bacillus thuringiensis', 1, 'WP', 'BIO', 'IRAC 11A', ['BIO_BACTERIA']),
                        $buildItem('MAT-BVTV-02', 40, 'g', 'Trichoderma harzianum', 'Trichoderma harzianum', 0, 'WP', 'BIO', 'BMO2', ['BIO_FUNGUS']),
                    ],
                ],
            ];

            foreach ($standardRecipes as $rcp) {
                $exists = DB::table('tank_mix_recipes')
                    ->where('cooperative_id', $coopId)
                    ->where('recipe_code', $rcp['recipe_code'])
                    ->exists();
                if ($exists) {
                    continue;
                }

                DB::table('tank_mix_recipes')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'recipe_code' => $rcp['recipe_code'],
                    'name' => $rcp['name'],
                    'target_pest' => $rcp['target_pest'],
                    'crop_name' => $rcp['crop_name'],
                    'tank_capacity_liters' => $rcp['tank_capacity_liters'],
                    'items' => json_encode($rcp['items'], JSON_UNESCAPED_UNICODE),
                    'overall_severity' => $rcp['overall_severity'],
                    'max_phi_days' => $rcp['max_phi_days'],
                    'catalog_version_code' => $versionCode,
                    'notes' => $rcp['notes'],
                    'status' => 'ACTIVE',
                    'created_by' => $officerId,
                    'updated_by' => $officerId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }
}
