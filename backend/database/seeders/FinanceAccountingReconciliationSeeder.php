<?php

namespace Database\Seeders;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Modules\Finance\Application\Services\JournalPostingService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;

/**
 * Chuẩn hóa toàn vẹn Sổ quỹ <-> Sổ cái kép (Thông tư 71/2024/TT-BTC) <-> BCTC (B01/B02/B03-HTX)
 * và bổ sung đầy đủ dữ liệu kiểm thử tài chính (SoD DRAFT/APPROVED, 5 dải tuổi nợ,
 * kịch bản biên Quyết toán Mùa vụ, và dữ liệu cô lập cho Tenant 2 HTX-MELINH-02).
 *
 * Thiết kế idempotent và chỉ thao tác trong phạm vi dữ liệu tài chính/kịch bản test,
 * tuyệt đối không xóa dữ liệu xã viên, vùng trồng, nhật ký canh tác hay hồ sơ OCOP.
 */
class FinanceAccountingReconciliationSeeder extends Seeder
{
    public function run(): void
    {
        ChartOfAccountSeeder::ensureDefaultsExist();

        $this->reconcileTanTienCooperative();
        $this->seedMeLinhIsolatedFinanceData();
    }

    private function reconcileTanTienCooperative(): void
    {
        $coop = DB::table('cooperatives')->where('cooperative_code', 'HTX-TANTIEN-01')->first();
        if (!$coop) {
            return;
        }
        $coopId = $coop->id;

        $accountantId = DB::table('users')->where('username', 'ketoan01')->value('id');
        $directorId = DB::table('users')->where('username', 'giamdoc01')->value('id')
            ?? DB::table('users')->where('username', 'admin_htx')->value('id');

        $membersByCode = DB::table('members')
            ->where('cooperative_id', $coopId)
            ->pluck('id', 'member_code')
            ->all();

        $memberNameByCode = [];
        foreach (DB::table('members')->where('cooperative_id', $coopId)->get(['member_code', 'identity_information']) as $m) {
            $info = json_decode((string) $m->identity_information, true) ?: [];
            $memberNameByCode[$m->member_code] = $info['full_name'] ?? $m->member_code;
        }

        $activeSeason = DB::table('crop_seasons')
            ->join('production_units', 'production_units.id', '=', 'crop_seasons.production_unit_id')
            ->where('production_units.cooperative_id', $coopId)
            ->where('crop_seasons.status', 'ACTIVE')
            ->select('crop_seasons.id', 'crop_seasons.name', 'crop_seasons.production_unit_id')
            ->first();

        $activeSeasonId = $activeSeason?->id;
        $today = Carbon::today();

        DB::transaction(function () use (
            $coopId,
            $accountantId,
            $directorId,
            $membersByCode,
            $memberNameByCode,
            $activeSeasonId,
            $today
        ) {
            // -----------------------------------------------------------------
            // 1. Chuẩn hóa 6 phiếu tháng 10/2026 & metadata các phiếu lịch sử
            // -----------------------------------------------------------------
            $octFixSpecs = [
                'PT-2026-10-01' => [
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'BANK_112',
                    'category' => 'BAN_NONG_SAN',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'payer_payee' => 'Tập đoàn WinCommerce',
                    'member_id' => null,
                    'evidence_reference' => json_encode(['payment_method' => 'BANK_TRANSFER']),
                ],
                'PT-2026-10-02' => [
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'CASH_111',
                    'category' => 'BAN_NONG_SAN',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'payer_payee' => 'Cửa hàng Nông sản OCOP Đà Lạt',
                    'member_id' => null,
                    'evidence_reference' => json_encode(['payment_method' => 'CASH']),
                ],
                'PT-2026-10-03' => [
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'BANK_112',
                    'category' => 'THANH_TOAN_CONG_NO',
                    'counterparty_scope' => 'INTERNAL_MEMBER',
                    'payer_payee' => 'Nguyễn Văn A (TV001)',
                    'member_id' => $membersByCode['TV001'] ?? null,
                    'evidence_reference' => json_encode(['payment_method' => 'BANK_TRANSFER']),
                ],
                'PC-2026-10-01' => [
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => 'BANK_112',
                    'category' => 'MUA_VAT_TU',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'payer_payee' => 'Công ty TNHH Bao Bì Nông Sản Lâm Đồng',
                    'member_id' => null,
                    'evidence_reference' => json_encode(['payment_method' => 'BANK_TRANSFER']),
                ],
                'PC-2026-10-02' => [
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => 'BANK_112',
                    'category' => 'CHI_PHI_VAN_HANH',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'payer_payee' => 'Trung tâm Kỹ thuật Tiêu chuẩn Đo lường Chất lượng 3 (Quatest 3)',
                    'member_id' => null,
                    'evidence_reference' => json_encode(['payment_method' => 'BANK_TRANSFER']),
                ],
                'PC-2026-10-03' => [
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => 'CASH_111',
                    'category' => 'CHI_PHI_VAN_HANH',
                    'counterparty_scope' => 'INTERNAL_MEMBER',
                    'payer_payee' => 'Tổ dịch vụ thu hoạch & sơ chế HTX Tân Tiến',
                    'member_id' => null,
                    'evidence_reference' => json_encode(['payment_method' => 'CASH']),
                ],
            ];

            foreach ($octFixSpecs as $voucherNo => $fields) {
                DB::table('cash_transactions')
                    ->where('cooperative_id', $coopId)
                    ->where('voucher_number', $voucherNo)
                    ->update($fields);
            }

            // Chuẩn hóa counterparty_scope cho phân phối thặng dư & phí dịch vụ nội bộ
            DB::table('cash_transactions')
                ->where('cooperative_id', $coopId)
                ->whereIn('category', ['PHAN_PHOI_THANG_DU', 'PROFIT_DISTRIBUTION', 'CHIA_THANG_DU', 'PHI_DICH_VU_HTX'])
                ->update(['counterparty_scope' => 'INTERNAL_MEMBER']);

            // -----------------------------------------------------------------
            // 2. Bổ sung 4 phiếu DRAFT / APPROVED phục vụ test Workflow & SoD
            // -----------------------------------------------------------------
            $workflowVouchers = [
                [
                    'voucher_number' => 'PT-2026-DRAFT-01',
                    'transaction_number' => 'TXN-2026-DR01',
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'CASH_111',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => 18500000,
                    'transaction_date' => '2026-12-18',
                    'category' => 'BAN_NONG_SAN',
                    'payer_payee' => 'Cửa hàng Đặc sản Đà Lạt Farm',
                    'description' => '[Chờ duyệt] Thu tiền mặt bán lẻ 500kg Ớt chuông Sweet Palermo hộp quà OCOP',
                    'status' => 'DRAFT',
                    'created_by' => $accountantId,
                    'approved_by' => null,
                    'evidence_reference' => json_encode(['payment_method' => 'CASH']),
                ],
                [
                    'voucher_number' => 'PC-2026-DRAFT-01',
                    'transaction_number' => 'TXN-2026-DR02',
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => 'BANK_112',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => 9200000,
                    'transaction_date' => '2026-12-18',
                    'category' => 'MUA_VAT_TU',
                    'payer_payee' => 'Công ty TNHH Bao Bì Nông Sản Lâm Đồng',
                    'description' => '[Chờ duyệt] Thanh toán chuyển khoản bổ sung tem truy xuất GS1 và hộp carton 2kg',
                    'status' => 'DRAFT',
                    'created_by' => $accountantId,
                    'approved_by' => null,
                    'evidence_reference' => json_encode(['payment_method' => 'BANK_TRANSFER']),
                ],
                [
                    'voucher_number' => 'PT-2026-APPR-01',
                    'transaction_number' => 'TXN-2026-AP01',
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'BANK_112',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => 26000000,
                    'transaction_date' => '2026-12-19',
                    'category' => 'BAN_NONG_SAN',
                    'payer_payee' => 'Chuỗi Siêu thị Tops Market',
                    'description' => '[Đã duyệt - Chờ ghi sổ] Thu chuyển khoản đợt hàng Ớt Palermo Đỏ tuần 50/2026',
                    'status' => 'APPROVED',
                    'created_by' => $accountantId,
                    'approved_by' => $directorId,
                    'evidence_reference' => json_encode(['payment_method' => 'BANK_TRANSFER']),
                ],
                [
                    'voucher_number' => 'PC-2026-APPR-01',
                    'transaction_number' => 'TXN-2026-AP02',
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => 'CASH_111',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => 6400000,
                    'transaction_date' => '2026-12-19',
                    'category' => 'CHI_PHI_VAN_HANH',
                    'payer_payee' => 'Trung tâm Bảo trì Điện lạnh Đà Lạt',
                    'description' => '[Đã duyệt - Chờ ghi sổ] Chi tiền mặt bảo dưỡng định kỳ kho mát bảo quản nông sản',
                    'status' => 'APPROVED',
                    'created_by' => $accountantId,
                    'approved_by' => $directorId,
                    'evidence_reference' => json_encode(['payment_method' => 'CASH']),
                ],
            ];

            foreach ($workflowVouchers as $wv) {
                $exists = DB::table('cash_transactions')
                    ->where('cooperative_id', $coopId)
                    ->where('voucher_number', $wv['voucher_number'])
                    ->exists();
                if (!$exists) {
                    DB::table('cash_transactions')->insert(array_merge($wv, [
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $coopId,
                        'member_id' => null,
                        'created_at' => $wv['transaction_date'].' 08:30:00',
                        'updated_at' => $wv['transaction_date'].' 09:00:00',
                    ]));
                }
            }

            // -----------------------------------------------------------------
            // 3. Chuẩn hóa & Bổ sung Công nợ (phủ đủ 5 nhóm tuổi nợ + PAYABLE 336)
            // -----------------------------------------------------------------
            $debtBackfills = [
                'CN-VT-2025-001' => ['member' => 'TV001', 'season' => $activeSeasonId, 'created' => '2025-11-05 09:00:00', 'due' => '2026-03-31', 'status' => 'SETTLED', 'outstanding' => 0],
                'CN-VT-2025-002' => ['member' => 'TV002', 'season' => $activeSeasonId, 'created' => '2025-11-06 09:00:00', 'due' => '2026-03-31'],
                'CN-VT-2025-003' => ['member' => 'TV004', 'season' => $activeSeasonId, 'created' => '2025-11-07 09:00:00', 'due' => '2026-04-15'],
                'CN-VT-2025-004' => ['member' => 'TV005', 'season' => null, 'created' => '2025-06-15 09:00:00', 'due' => '2025-12-31'],
                'CN-VT-2025-005' => ['member' => 'TV007', 'season' => $activeSeasonId, 'created' => '2025-11-09 09:00:00', 'due' => '2026-04-30'],
                'CN-VT-2025-006' => ['member' => 'TV011', 'season' => $activeSeasonId, 'created' => '2025-11-10 09:00:00', 'due' => '2026-03-31'],
                'CN-VT-2025-007' => ['member' => 'TV013', 'season' => $activeSeasonId, 'created' => '2025-11-11 09:00:00', 'due' => '2026-04-30'],
                // 61-90 ngày quá hạn
                'CN-VT-2025-008' => ['member' => 'TV017', 'season' => $activeSeasonId, 'created' => '2025-11-12 09:00:00', 'due' => $today->copy()->subDays(75)->toDateString()],
                // 1-30 ngày quá hạn
                'CN-VT-2026-NEW-01' => ['member' => 'TV012', 'season' => $activeSeasonId, 'created' => '2026-09-15 09:00:00', 'due' => $today->copy()->subDays(25)->toDateString()],
                'CN-VT-2026-NEW-02' => ['member' => 'TV013', 'season' => $activeSeasonId, 'created' => '2026-10-05 09:00:00', 'due' => $today->copy()->subDays(10)->toDateString()],
                // 31-60 ngày quá hạn
                'CN-VT-2026-MID-01' => ['member' => 'TV015', 'season' => $activeSeasonId, 'created' => '2026-06-20 09:00:00', 'due' => $today->copy()->subDays(45)->toDateString()],
                // >90 ngày quá hạn
                'CN-VT-2025-OLD-01' => ['member' => 'TV021', 'season' => null, 'created' => '2025-11-20 09:00:00', 'due' => '2026-05-31'],
                'CN-VT-2025-SETTLED-01' => ['member' => 'TV001', 'season' => $activeSeasonId, 'created' => '2025-11-10 09:00:00', 'due' => '2026-10-25'],
            ];

            foreach ($debtBackfills as $code => $cfg) {
                $mId = $membersByCode[$cfg['member']] ?? null;
                $updateFields = [
                    'member_id' => $mId,
                    'counterparty_id' => $mId,
                    'crop_season_id' => $cfg['season'],
                    'due_date' => $cfg['due'],
                    'created_at' => $cfg['created'],
                ];
                if (isset($cfg['status'])) {
                    $updateFields['status'] = $cfg['status'];
                }
                if (array_key_exists('outstanding', $cfg)) {
                    $updateFields['outstanding_amount'] = $cfg['outstanding'];
                }
                DB::table('receivable_payables')
                    ->where('cooperative_id', $coopId)
                    ->where('debt_code', $code)
                    ->update($updateFields);
            }

            // Bổ sung 2 khoản Phải thu TRONG HẠN + 1 khoản Phải trả Xã viên TK 336
            $additionalDebts = [
                [
                    'debt_code' => 'CN-VT-2026-CUR-01',
                    'debt_type' => 'RECEIVABLE',
                    'counterparty_type' => 'MEMBER',
                    'member_code' => 'TV003',
                    'original_amount' => 9500000,
                    'outstanding_amount' => 9500000,
                    'due_date' => $today->copy()->addDays(25)->toDateString(),
                    'created_at' => '2026-11-15 09:00:00',
                    'crop_season_id' => $activeSeasonId,
                    'status' => 'OPEN',
                    'description' => 'Ứng vật tư phân bón vi lượng & màng phủ nông nghiệp vụ mới (Trong hạn thanh toán)',
                ],
                [
                    'debt_code' => 'CN-VT-2026-CUR-02',
                    'debt_type' => 'RECEIVABLE',
                    'counterparty_type' => 'MEMBER',
                    'member_code' => 'TV006',
                    'original_amount' => 11000000,
                    'outstanding_amount' => 11000000,
                    'due_date' => $today->copy()->addDays(35)->toDateString(),
                    'created_at' => '2026-11-20 09:00:00',
                    'crop_season_id' => $activeSeasonId,
                    'status' => 'OPEN',
                    'description' => 'Ứng hạt giống ớt chuông Palermo F1 & chế phẩm Trichoderma vụ Đông Xuân (Trong hạn)',
                ],
                [
                    'debt_code' => 'CN-TRA-XV-2026-01',
                    'debt_type' => 'PAYABLE',
                    'counterparty_type' => 'MEMBER',
                    'member_code' => 'TV003',
                    'original_amount' => 12500000,
                    'outstanding_amount' => 12500000,
                    'due_date' => $today->copy()->addDays(15)->toDateString(),
                    'created_at' => '2026-12-12 10:00:00',
                    'crop_season_id' => $activeSeasonId,
                    'status' => 'OPEN',
                    'description' => 'Phải trả tiền nông sản thu mua xã viên Lê Văn C (TK 336 — Chờ chi ngân hàng)',
                ],
            ];

            foreach ($additionalDebts as $ad) {
                $exists = DB::table('receivable_payables')
                    ->where('cooperative_id', $coopId)
                    ->where('debt_code', $ad['debt_code'])
                    ->exists();
                if (!$exists) {
                    $mId = $membersByCode[$ad['member_code']] ?? null;
                    $mName = $memberNameByCode[$ad['member_code']] ?? $ad['member_code'];
                    DB::table('receivable_payables')->insert([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $coopId,
                        'debt_code' => $ad['debt_code'],
                        'debt_type' => $ad['debt_type'],
                        'counterparty_type' => $ad['counterparty_type'],
                        'counterparty_id' => $mId,
                        'counterparty_name' => $mName,
                        'member_id' => $mId,
                        'crop_season_id' => $ad['crop_season_id'],
                        'original_amount' => $ad['original_amount'],
                        'outstanding_amount' => $ad['outstanding_amount'],
                        'due_date' => $ad['due_date'],
                        'status' => $ad['status'],
                        'description' => $ad['description'],
                        'created_at' => $ad['created_at'],
                        'updated_at' => $ad['created_at'],
                    ]);
                }
            }

            // Bảo đảm khoản công nợ đã tất toán CN-VT-2025-SETTLED-01 có dòng lịch sử debt_settlements tương ứng
            // để chức năng tái dựng công nợ theo mốc ngày (As-of-Date) khớp tuyệt đối với sổ cái TK 136.
            $settledDebt = DB::table('receivable_payables')
                ->where('cooperative_id', $coopId)
                ->where('debt_code', 'CN-VT-2025-SETTLED-01')
                ->first();
            if ($settledDebt) {
                $hasSettlement = DB::table('debt_settlements')
                    ->where('cooperative_id', $coopId)
                    ->where('debt_id', $settledDebt->id)
                    ->exists();
                if (!$hasSettlement) {
                    $pt03Id = DB::table('cash_transactions')
                        ->where('cooperative_id', $coopId)
                        ->where('voucher_number', 'PT-2026-10-03')
                        ->value('id');
                    DB::table('debt_settlements')->insert([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $coopId,
                        'debt_id' => $settledDebt->id,
                        'settlement_type' => 'CASH_PAYMENT',
                        'status' => 'POSTED',
                        'settlement_date' => '2026-10-28',
                        'amount' => (float) $settledDebt->original_amount,
                        'payment_method' => 'BANK_TRANSFER',
                        'cash_transaction_id' => $pt03Id,
                        'reference_number' => 'PT-2026-10-03',
                        'note' => 'Tất toán công nợ vật tư xã viên TV001 qua chuyển khoản (khớp PT-2026-10-03)',
                        'created_by' => $accountantId,
                        'created_at' => '2026-10-28 14:00:00',
                    ]);
                }
            }

            // -----------------------------------------------------------------
            // 4. Bổ sung 3 đợt thu hoạch UNSETTLED cho các kịch bản biên Quyết toán
            // -----------------------------------------------------------------
            if ($activeSeasonId) {
                $edgeHarvests = [
                    // Case 1: TV017 — Dư nợ (18tr) > Giá trị thu mua (11.7tr) => Thực nhận = 0, kết chuyển nợ dư!
                    [
                        'plot_code' => 'PLOT-TT-XV017-01',
                        'weighing_slip_code' => 'PC-SK-2026-EDGE01',
                        'harvest_date' => '2026-02-18',
                        'quantity' => 400,
                        'rejection_weight_kg' => 20,
                        'grade' => 'GRADE_A',
                        'grade_a_kg' => 220,
                        'grade_b_kg' => 160,
                        'reject_kg' => 20,
                        'is_over_quota' => false,
                        'quota_excess_kg' => 0,
                        'quota_audit_status' => 'APPROVED',
                        'quota_audit_note' => null,
                    ],
                    // Case 2: TV011 — Vượt trần sinh thái (tạm giữ 350kg chờ BKS đối soát & quyết toán bổ sung)
                    [
                        'plot_code' => 'PLOT-TT-XV011-01',
                        'weighing_slip_code' => 'PC-SK-2026-EDGE02',
                        'harvest_date' => '2026-02-20',
                        'quantity' => 1200,
                        'rejection_weight_kg' => 0,
                        'grade' => 'GRADE_A',
                        'grade_a_kg' => 900,
                        'grade_b_kg' => 300,
                        'reject_kg' => 0,
                        'is_over_quota' => true,
                        'quota_excess_kg' => 350,
                        'quota_audit_status' => 'NEEDS_RECONCILIATION',
                        'quota_audit_note' => 'Sản lượng đợt cân vượt trần sinh thái 350 kg — Tạm giữ thanh toán phần vượt chờ Ban Kiểm soát đối soát thực địa.',
                    ],
                    // Case 3: TV012 — Thu hoạch chuẩn (A+B) để test quyết toán chuyển khoản BANK_112 hoặc PAYABLE_336
                    [
                        'plot_code' => 'PLOT-TT-XV012-01',
                        'weighing_slip_code' => 'PC-SK-2026-EDGE03',
                        'harvest_date' => '2026-02-22',
                        'quantity' => 700,
                        'rejection_weight_kg' => 0,
                        'grade' => 'GRADE_A',
                        'grade_a_kg' => 500,
                        'grade_b_kg' => 200,
                        'reject_kg' => 0,
                        'is_over_quota' => false,
                        'quota_excess_kg' => 0,
                        'quota_audit_status' => 'APPROVED',
                        'quota_audit_note' => null,
                    ],
                ];

                foreach ($edgeHarvests as $eh) {
                    $plotId = DB::table('farm_plots')->where('plot_code', $eh['plot_code'])->value('id');
                    if (!$plotId) {
                        continue;
                    }
                    $exists = DB::table('harvests')
                        ->where('crop_season_id', $activeSeasonId)
                        ->where('weighing_slip_code', $eh['weighing_slip_code'])
                        ->exists();
                    if (!$exists) {
                        DB::table('harvests')->insert([
                            'id' => (string) Str::uuid(),
                            'crop_season_id' => $activeSeasonId,
                            'plot_id' => $plotId,
                            'stage_number' => 1,
                            'harvest_date' => $eh['harvest_date'],
                            'weighing_slip_code' => $eh['weighing_slip_code'],
                            'quantity' => $eh['quantity'],
                            'rejection_weight_kg' => $eh['rejection_weight_kg'],
                            'unit' => 'KG',
                            'grade' => $eh['grade'],
                            'brix_level' => 8.4,
                            'uniformity_rate' => 92.5,
                            'kcs_status' => 'PASSED',
                            'is_over_quota' => $eh['is_over_quota'],
                            'quota_excess_kg' => $eh['quota_excess_kg'],
                            'quota_audit_status' => $eh['quota_audit_status'],
                            'quota_audit_note' => $eh['quota_audit_note'],
                            'quality_information' => json_encode([
                                'grade_a_kg' => $eh['grade_a_kg'],
                                'grade_b_kg' => $eh['grade_b_kg'],
                                'reject_kg' => $eh['reject_kg'],
                                'brix_level' => 8.4,
                                'uniformity_rate' => 92.5,
                                'is_settled' => false,
                            ]),
                            'created_at' => $eh['harvest_date'].' 14:00:00',
                            'updated_at' => $eh['harvest_date'].' 14:00:00',
                        ]);
                    }
                }
            }

            // -----------------------------------------------------------------
            // 5. Tái xây dựng Sổ Cái Kép TT 71/2024 cho HTX-TANTIEN-01
            //    Đảm bảo:
            //    - 100% TK cấp 1 chuẩn ChartOfAccounts (không còn lẫn 1111/1121/4111)
            //    - 100% Cashbook === General Ledger (TK 111 & TK 112 khớp từng đồng)
            //    - B01-HTX cân đối 100% ở cả 4 năm 2023, 2024, 2025, 2026
            //    - B02-HTX tách đúng Nội bộ / Bên ngoài
            //    - Có bút toán kết chuyển cuối năm 2023 & 2024 qua TK 911 -> 421 & trích quỹ 414
            // -----------------------------------------------------------------
            $this->rebuildBalancedLedgerForTanTien($coopId, $accountantId, $membersByCode);

            // Backfill incurred_date = DATE(created_at) & niêm phong số dư các kỳ CLOSED
            $this->syncIncurredDatesAndSealClosedPeriods($coopId);
        });
    }

    private function rebuildBalancedLedgerForTanTien(string $coopId, ?string $accountantId, array $membersByCode): void
    {
        // Xóa sạch journal_entries & journal_lines cũ của HTX Tân Tiến rồi dựng lại chuẩn xác 100%
        $oldIds = DB::table('journal_entries')->where('cooperative_id', $coopId)->pluck('id');
        if ($oldIds->isNotEmpty()) {
            DB::table('journal_lines')->whereIn('journal_entry_id', $oldIds)->delete();
            DB::table('journal_entries')->whereIn('id', $oldIds)->delete();
        }

        $periods = DB::table('accounting_periods')
            ->where('cooperative_id', $coopId)
            ->get(['id', 'period_code', 'start_date', 'end_date']);

        $findPeriodId = function (string $date) use ($periods): ?string {
            foreach ($periods as $p) {
                if ($date >= (string) $p->start_date && $date <= (string) $p->end_date) {
                    return $p->id;
                }
            }

            return null;
        };

        $insertEntry = function (
            string $entryNumber,
            string $postingDate,
            string $sourceType,
            ?string $sourceId,
            string $description,
            array $lines
        ) use ($coopId, $accountantId, $findPeriodId): void {
            $jeId = (string) Str::uuid();
            DB::table('journal_entries')->insert([
                'id' => $jeId,
                'cooperative_id' => $coopId,
                'fiscal_period_id' => $findPeriodId($postingDate),
                'entry_number' => $entryNumber,
                'posting_date' => $postingDate,
                'source_type' => $sourceType,
                'source_id' => $sourceId,
                'description' => $description,
                'status' => 'POSTED',
                'created_by' => $accountantId,
                'posted_by' => $accountantId,
                'created_at' => $postingDate.' 10:00:00',
                'updated_at' => $postingDate.' 10:00:00',
            ]);

            foreach ($lines as $l) {
                if ((float) ($l['debit'] ?? 0) <= 0 && (float) ($l['credit'] ?? 0) <= 0) {
                    continue;
                }
                DB::table('journal_lines')->insert([
                    'id' => (string) Str::uuid(),
                    'journal_entry_id' => $jeId,
                    'account_code' => $l['account'],
                    'debit_amount' => round((float) ($l['debit'] ?? 0), 2),
                    'credit_amount' => round((float) ($l['credit'] ?? 0), 2),
                    'member_id' => $l['member_id'] ?? null,
                    'partner_scope' => $l['scope'] ?? 'EXTERNAL_NON_MEMBER',
                    'material_id' => null,
                    'created_at' => $postingDate.' 10:00:00',
                    'updated_at' => $postingDate.' 10:00:00',
                ]);
            }
        };

        // 5.1. Ghi nhận bút toán gốc cho các khoản Công nợ NCC (Nhập kho Nợ 152 / Có 331)
        //      và Công nợ Xã viên ứng vật tư (Xuất vật tư trả chậm Nợ 136 / Có 511)
        //      và Công nợ Phải trả Xã viên chờ chi (Nợ 156 / Có 336)
        $debts = DB::table('receivable_payables')
            ->where('cooperative_id', $coopId)
            ->orderBy('created_at')
            ->get();

        foreach ($debts as $d) {
            $amount = (float) $d->original_amount;
            if ($amount <= 0) {
                continue;
            }
            $postDate = substr((string) $d->created_at, 0, 10);
            if ($d->debt_type === 'PAYABLE' && $d->counterparty_type === 'SUPPLIER') {
                $insertEntry(
                    'JE-NK-'.$d->debt_code,
                    $postDate,
                    'STOCK_RECEIPT',
                    $d->id,
                    "Nhập kho vật tư công nợ NCC [{$d->debt_code}] - {$d->counterparty_name}",
                    [
                        ['account' => '152', 'debit' => $amount, 'credit' => 0, 'scope' => 'EXTERNAL_NON_MEMBER'],
                        ['account' => '331', 'debit' => 0, 'credit' => $amount, 'scope' => 'EXTERNAL_NON_MEMBER'],
                    ]
                );
            } elseif ($d->debt_type === 'PAYABLE' && $d->counterparty_type === 'MEMBER') {
                $insertEntry(
                    'JE-TM-'.$d->debt_code,
                    $postDate,
                    'HARVEST_SETTLEMENT',
                    $d->id,
                    "Ghi nhận phải trả thu mua nông sản xã viên [{$d->debt_code}] - {$d->counterparty_name}",
                    [
                        ['account' => '156', 'debit' => $amount, 'credit' => 0, 'member_id' => $d->member_id, 'scope' => 'INTERNAL_MEMBER'],
                        ['account' => '336', 'debit' => 0, 'credit' => $amount, 'member_id' => $d->member_id, 'scope' => 'INTERNAL_MEMBER'],
                    ]
                );
            } elseif ($d->debt_type === 'RECEIVABLE' && $d->counterparty_type === 'MEMBER') {
                // Tránh ghi trùng nợ cấn trừ đã tạo ở các đợt quyết toán 2025 HT/TD (không có bản ghi receivable riêng)
                $insertEntry(
                    'JE-XK-'.$d->debt_code,
                    $postDate,
                    'STOCK_ISSUE',
                    $d->id,
                    "Xuất vật tư trả chậm đầu vụ xã viên [{$d->debt_code}] - {$d->counterparty_name}",
                    [
                        ['account' => '136', 'debit' => $amount, 'credit' => 0, 'member_id' => $d->member_id, 'scope' => 'INTERNAL_MEMBER'],
                        ['account' => '511', 'debit' => 0, 'credit' => $amount, 'member_id' => $d->member_id, 'scope' => 'INTERNAL_MEMBER'],
                    ]
                );
            }
        }

        // Bổ sung bút toán xuất vật tư nợ ứng với 2 đợt quyết toán 2025 (HT1 & TD1) có cấn trừ nợ trên phiếu QT
        $tv001 = $membersByCode['TV001'] ?? null;
        $insertEntry('JE-XK-2025-HT1', '2025-02-10', 'STOCK_ISSUE', null, 'Xuất vật tư trả chậm đầu vụ Hè Thu 2025 (cấn trừ tại PC-QT-2025-HT1)', [
            ['account' => '136', 'debit' => 24868750, 'credit' => 0, 'member_id' => $tv001, 'scope' => 'INTERNAL_MEMBER'],
            ['account' => '511', 'debit' => 0, 'credit' => 24868750, 'member_id' => $tv001, 'scope' => 'INTERNAL_MEMBER'],
        ]);
        $insertEntry('JE-XK-2025-TD1', '2025-06-10', 'STOCK_ISSUE', null, 'Xuất vật tư trả chậm đầu vụ Thu Đông 2025 (cấn trừ tại PC-QT-2025-TD1)', [
            ['account' => '136', 'debit' => 20137500, 'credit' => 0, 'member_id' => $tv001, 'scope' => 'INTERNAL_MEMBER'],
            ['account' => '511', 'debit' => 0, 'credit' => 20137500, 'member_id' => $tv001, 'scope' => 'INTERNAL_MEMBER'],
        ]);

        // 5.2. Hạch toán 100% các phiếu thu/chi đã POSTED và REVERSED (bỏ qua DRAFT / APPROVED)
        $cashTxs = DB::table('cash_transactions')
            ->where('cooperative_id', $coopId)
            ->whereIn('status', ['POSTED', 'REVERSED'])
            ->orderBy('transaction_date')
            ->orderBy('created_at')
            ->get();

        // Map phiếu trả nợ NCC (để định khoản Nợ 331 thay vì Nợ 152)
        $supplierSettlementTxIds = DB::table('debt_settlements as ds')
            ->join('receivable_payables as rp', 'rp.id', '=', 'ds.debt_id')
            ->where('ds.cooperative_id', $coopId)
            ->where('rp.debt_type', 'PAYABLE')
            ->whereNotNull('ds.cash_transaction_id')
            ->pluck('ds.cash_transaction_id')
            ->all();

        $grossProduceByYear = [2023 => 0.0, 2024 => 0.0, 2025 => 0.0];

        foreach ($cashTxs as $tx) {
            $txDate = substr((string) $tx->transaction_date, 0, 10);
            $txYear = (int) substr($txDate, 0, 4);
            $cashAcc = ($tx->fund_channel ?? 'CASH_111') === 'BANK_112' ? '112' : '111';
            $amount = (float) $tx->amount;
            $cat = strtoupper(trim((string) $tx->category));
            $scope = $tx->counterparty_scope ?: ($tx->member_id ? 'INTERNAL_MEMBER' : 'EXTERNAL_NON_MEMBER');
            $isIncome = in_array(strtoupper((string) $tx->transaction_type), ['INCOME', 'RECEIPT'], true);

            // Cặp bút toán đảo (REVERSED original + REV-* counter-entry) tự triệt tiêu về 0
            if ($tx->reversal_of_id !== null) {
                $insertEntry(
                    'JE-'.$tx->voucher_number,
                    $txDate,
                    'CASH_TRANSACTION_REVERSAL',
                    $tx->id,
                    $tx->description ?: "Bút toán đảo {$tx->voucher_number}",
                    [
                        ['account' => '511', 'debit' => $amount, 'credit' => 0, 'member_id' => $tx->member_id, 'scope' => $scope],
                        ['account' => $cashAcc, 'debit' => 0, 'credit' => $amount, 'member_id' => $tx->member_id, 'scope' => $scope],
                    ]
                );
                continue;
            }

            // Phiếu quyết toán mùa vụ (QUYET_TOAN_MUA_VU):
            // Định khoản đầy đủ TT 71/2024: Nợ 156 / Có 336 (gross); Nợ 336 / Có 511 (phí) + Có 136 (cấn trừ nợ) + Có 111/112 (thực chi)
            if (!$isIncome && $cat === 'QUYET_TOAN_MUA_VU') {
                $evRef = is_string($tx->evidence_reference) ? (json_decode($tx->evidence_reference, true) ?: []) : [];
                $debtOffset = (float) ($evRef['debt_offset'] ?? 0);
                $serviceFee = (float) ($evRef['service_fee'] ?? 0);
                $gross = (float) ($evRef['gross_produce_value'] ?? 0);

                // Trường hợp PC-2026-001 (HtxTanTienFullSystemSeeder) có phiếu PT-2026-005 thu phí riêng 1.093.750đ
                // và debt_settlement 7.500.000đ -> gross = 35.156.250 + 7.500.000 = 42.656.250 (chưa gồm phí tách phiếu riêng)
                if ($tx->voucher_number === 'PC-2026-001' && $gross <= 0) {
                    $debtOffset = 7500000.0;
                    $serviceFee = 0.0; // Phí 1.093.750đ đã ghi ở phiếu thu PT-2026-005 riêng
                    $gross = $amount + $debtOffset;
                } elseif ($gross <= 0) {
                    $gross = $amount + $debtOffset + $serviceFee;
                }

                // Bảo đảm tổng bên Có = tổng bên Nợ (tránh chênh do làm tròn ở seed cũ)
                $totalCleared = round($serviceFee + $debtOffset + $amount, 2);
                $gross = $totalCleared;

                if (isset($grossProduceByYear[$txYear])) {
                    $grossProduceByYear[$txYear] += $gross;
                }

                $lines = [
                    ['account' => '156', 'debit' => $gross, 'credit' => 0, 'member_id' => $tx->member_id, 'scope' => 'INTERNAL_MEMBER'],
                    ['account' => '336', 'debit' => 0, 'credit' => $gross, 'member_id' => $tx->member_id, 'scope' => 'INTERNAL_MEMBER'],
                    ['account' => '336', 'debit' => $gross, 'credit' => 0, 'member_id' => $tx->member_id, 'scope' => 'INTERNAL_MEMBER'],
                ];
                if ($serviceFee > 0) {
                    $lines[] = ['account' => '511', 'debit' => 0, 'credit' => $serviceFee, 'member_id' => $tx->member_id, 'scope' => 'INTERNAL_MEMBER'];
                }
                if ($debtOffset > 0) {
                    $lines[] = ['account' => '136', 'debit' => 0, 'credit' => $debtOffset, 'member_id' => $tx->member_id, 'scope' => 'INTERNAL_MEMBER'];
                }
                if ($amount > 0) {
                    $lines[] = ['account' => $cashAcc, 'debit' => 0, 'credit' => $amount, 'member_id' => $tx->member_id, 'scope' => 'INTERNAL_MEMBER'];
                }

                $insertEntry(
                    'JE-'.$tx->voucher_number,
                    $txDate,
                    'HARVEST_SETTLEMENT',
                    $tx->id,
                    $tx->description ?: "Quyết toán thu mua nông sản [{$tx->voucher_number}]",
                    $lines
                );
                continue;
            }

            if ($isIncome) {
                $creditAcc = match (true) {
                    in_array($cat, ['GOP_VON', 'GOP_VON_DIEU_LE', 'CAPITAL_CONTRIBUTION', 'THU_GOP_VON'], true) => '411',
                    in_array($cat, ['THANH_TOAN_CONG_NO', 'THU_NO'], true) => ($scope === 'INTERNAL_MEMBER' ? '136' : '131'),
                    default => '511',
                };

                $insertEntry(
                    'JE-'.$tx->voucher_number,
                    $txDate,
                    'CASH_TRANSACTION',
                    $tx->id,
                    $tx->description ?: "Hạch toán phiếu thu [{$tx->voucher_number}]",
                    [
                        ['account' => $cashAcc, 'debit' => $amount, 'credit' => 0, 'member_id' => $tx->member_id, 'scope' => $scope],
                        ['account' => $creditAcc, 'debit' => 0, 'credit' => $amount, 'member_id' => $tx->member_id, 'scope' => $scope],
                    ]
                );
            } else {
                $isSupplierPayableSettlement = in_array($tx->id, $supplierSettlementTxIds, true);
                $debitAcc = match (true) {
                    $isSupplierPayableSettlement => '331',
                    in_array($cat, ['TRA_NO_NCC', 'THANH_TOAN_CONG_NO', 'TRA_NO'], true) => ($scope === 'INTERNAL_MEMBER' ? '336' : '331'),
                    in_array($cat, ['MUA_VAT_TU', 'CHI_MUA_VAT_TU', 'NHAP_VAT_TU', 'VAT_TU', 'MATERIAL_PURCHASE'], true) => '152',
                    in_array($cat, ['PHAN_PHOI_THANG_DU', 'PROFIT_DISTRIBUTION', 'CHIA_THANG_DU'], true) => '421',
                    default => '642',
                };

                $srcType = in_array($cat, ['PHAN_PHOI_THANG_DU', 'PROFIT_DISTRIBUTION', 'CHIA_THANG_DU'], true)
                    ? 'SURPLUS_DISTRIBUTION'
                    : 'CASH_TRANSACTION';

                $insertEntry(
                    'JE-'.$tx->voucher_number,
                    $txDate,
                    $srcType,
                    $tx->id,
                    $tx->description ?: "Hạch toán phiếu chi [{$tx->voucher_number}]",
                    [
                        ['account' => $debitAcc, 'debit' => $amount, 'credit' => 0, 'member_id' => $tx->member_id, 'scope' => $scope],
                        ['account' => $cashAcc, 'debit' => 0, 'credit' => $amount, 'member_id' => $tx->member_id, 'scope' => $scope],
                    ]
                );
            }
        }

        // 5.3. Ghi nhận Giá vốn nông sản xuất bán (Nợ 632 / Có 156) cho 2023, 2024, 2025
        //      để tồn kho nông sản 156 đã xuất bán được kết chuyển vào giá vốn hàng bán
        foreach ([2023 => '2023-12-28', 2024 => '2024-12-28', 2025 => '2025-12-28'] as $yr => $cogsDate) {
            $cogs = round($grossProduceByYear[$yr] ?? 0.0, 2);
            if ($cogs > 0) {
                $insertEntry(
                    "JE-GV-{$yr}-001",
                    $cogsDate,
                    'STOCK_ISSUE',
                    null,
                    "Kết chuyển giá vốn nông sản xuất bán ra thị trường năm {$yr}",
                    [
                        ['account' => '632', 'debit' => $cogs, 'credit' => 0, 'scope' => 'EXTERNAL_NON_MEMBER'],
                        ['account' => '156', 'debit' => 0, 'credit' => $cogs, 'scope' => 'EXTERNAL_NON_MEMBER'],
                    ]
                );
            }
        }

        // 5.4. Trích lập Quỹ chung không chia (Nợ 421 / Có 414) theo Nghị quyết ĐHĐCĐ 2023 & 2024
        $insertEntry('JE-QUY-2023-01', '2024-02-25', 'SURPLUS_DISTRIBUTION', null, 'Trích lập Quỹ chung không chia từ thặng dư niên độ 2023 (NQ-DHDCD-2024-01)', [
            ['account' => '421', 'debit' => 180000000, 'credit' => 0, 'scope' => 'INTERNAL_MEMBER'],
            ['account' => '414', 'debit' => 0, 'credit' => 180000000, 'scope' => 'INTERNAL_MEMBER'],
        ]);
        $insertEntry('JE-QUY-2024-01', '2025-03-28', 'SURPLUS_DISTRIBUTION', null, 'Trích lập Quỹ chung không chia từ thặng dư niên độ 2024 (NQ-DHDCD-2025-01)', [
            ['account' => '421', 'debit' => 380000000, 'credit' => 0, 'scope' => 'INTERNAL_MEMBER'],
            ['account' => '414', 'debit' => 0, 'credit' => 380000000, 'scope' => 'INTERNAL_MEMBER'],
        ]);

        // 5.5. Bút toán Kết chuyển Cuối năm (YEAR_END_CLOSING qua TK 911 -> TK 421) cho các năm đã khóa sổ (2023, 2024)
        foreach ([2023, 2024] as $closingYear) {
            $this->postYearEndClosingEntry($coopId, $closingYear, $insertEntry);
        }
    }

    private function postYearEndClosingEntry(string $coopId, int $year, callable $insertEntry): void
    {
        $rows = DB::table('journal_lines as jl')
            ->join('journal_entries as je', 'je.id', '=', 'jl.journal_entry_id')
            ->where('je.cooperative_id', $coopId)
            ->where('je.status', 'POSTED')
            ->where('je.source_type', '!=', 'YEAR_END_CLOSING')
            ->whereDate('je.posting_date', '>=', sprintf('%04d-01-01', $year))
            ->whereDate('je.posting_date', '<=', sprintf('%04d-12-31', $year))
            ->whereIn('jl.account_code', ['511', '632', '642'])
            ->select(
                'jl.account_code',
                'jl.partner_scope',
                DB::raw('SUM(jl.debit_amount) as dr'),
                DB::raw('SUM(jl.credit_amount) as cr')
            )
            ->groupBy('jl.account_code', 'jl.partner_scope')
            ->get();

        $lines = [];
        $netSurplus = 0.0;

        foreach ($rows as $r) {
            $scope = $r->partner_scope ?: 'EXTERNAL_NON_MEMBER';
            if ($r->account_code === '511') {
                $netRev = round((float) $r->cr - (float) $r->dr, 2);
                if ($netRev > 0) {
                    $lines[] = ['account' => '511', 'debit' => $netRev, 'credit' => 0, 'scope' => $scope];
                    $lines[] = ['account' => '911', 'debit' => 0, 'credit' => $netRev, 'scope' => $scope];
                    $netSurplus += $netRev;
                }
            } elseif (in_array($r->account_code, ['632', '642'], true)) {
                $netExp = round((float) $r->dr - (float) $r->cr, 2);
                if ($netExp > 0) {
                    $lines[] = ['account' => '911', 'debit' => $netExp, 'credit' => 0, 'scope' => $scope];
                    $lines[] = ['account' => $r->account_code, 'debit' => 0, 'credit' => $netExp, 'scope' => $scope];
                    $netSurplus -= $netExp;
                }
            }
        }

        $netSurplus = round($netSurplus, 2);
        if ($netSurplus > 0) {
            $lines[] = ['account' => '911', 'debit' => $netSurplus, 'credit' => 0, 'scope' => 'INTERNAL_MEMBER'];
            $lines[] = ['account' => '421', 'debit' => 0, 'credit' => $netSurplus, 'scope' => 'INTERNAL_MEMBER'];
        } elseif ($netSurplus < 0) {
            $loss = abs($netSurplus);
            $lines[] = ['account' => '421', 'debit' => $loss, 'credit' => 0, 'scope' => 'INTERNAL_MEMBER'];
            $lines[] = ['account' => '911', 'debit' => 0, 'credit' => $loss, 'scope' => 'INTERNAL_MEMBER'];
        }

        if (count($lines) >= 2) {
            $insertEntry(
                "JE-KC-{$year}-1231",
                "{$year}-12-31",
                'YEAR_END_CLOSING',
                null,
                "Bút toán kết chuyển doanh thu, chi phí xác định kết quả hoạt động năm tài chính {$year} (TK 911 -> TK 421)",
                $lines
            );
        }
    }

    /**
     * Seed dữ liệu tài chính cô lập cho Tenant 2 (HTX-MELINH-02) phục vụ kiểm thử Tenant Isolation (Nguyên tắc A).
     */
    private function seedMeLinhIsolatedFinanceData(): void
    {
        $ml = DB::table('cooperatives')->where('cooperative_code', 'HTX-MELINH-02')->first();
        if (!$ml) {
            return;
        }
        $mlId = $ml->id;

        $mlAccountantId = DB::table('users')->where('username', 'ketoan_melinh')->value('id');
        $mlOwnerId = DB::table('users')->where('username', 'admin_melinh')->value('id');
        $mlMember = DB::table('members')->where('cooperative_id', $mlId)->first();
        $mlMemberInfo = $mlMember ? (json_decode((string) $mlMember->identity_information, true) ?: []) : [];
        $mlMemberName = $mlMemberInfo['full_name'] ?? 'Trần Văn Mê Linh';
        $today = Carbon::today();

        DB::transaction(function () use ($mlId, $mlAccountantId, $mlOwnerId, $mlMember, $mlMemberName, $today) {
            // 1. Accounting Periods for HTX-MELINH-02
            foreach ([
                ['2025-FY', '2025-01-01', '2025-12-31', 'CLOSED', '2026-01-10 17:00:00'],
                ['2026-Q4', '2026-10-01', '2026-12-31', 'OPEN', null],
            ] as [$code, $start, $end, $status, $closedAt]) {
                $exists = DB::table('accounting_periods')
                    ->where('cooperative_id', $mlId)
                    ->where('period_code', $code)
                    ->exists();
                if (!$exists) {
                    DB::table('accounting_periods')->insert([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $mlId,
                        'period_code' => $code,
                        'start_date' => $start,
                        'end_date' => $end,
                        'status' => $status,
                        'closed_by' => $closedAt ? $mlAccountantId : null,
                        'closed_at' => $closedAt,
                        'created_at' => $start.' 08:00:00',
                        'updated_at' => $closedAt ?? ($start.' 08:00:00'),
                    ]);
                }
            }

            // 2. Cash Transactions for HTX-MELINH-02 (4 POSTED + 1 DRAFT)
            $mlCash = [
                [
                    'voucher_number' => 'PT-ML-2025-VON01',
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'BANK_112',
                    'counterparty_scope' => 'INTERNAL_MEMBER',
                    'amount' => 500000000,
                    'transaction_date' => '2025-02-10',
                    'category' => 'GOP_VON',
                    'payer_payee' => $mlMemberName,
                    'member_id' => $mlMember?->id,
                    'description' => 'Thu góp vốn điều lệ sáng lập HTX Nông nghiệp Xanh Mê Linh (TK Ngân hàng)',
                    'status' => 'POSTED',
                    'payment_method' => 'BANK_TRANSFER',
                ],
                [
                    'voucher_number' => 'PT-ML-2025-TM01',
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'CASH_111',
                    'counterparty_scope' => 'INTERNAL_MEMBER',
                    'amount' => 120000000,
                    'transaction_date' => '2025-02-15',
                    'category' => 'GOP_VON',
                    'payer_payee' => $mlMemberName,
                    'member_id' => $mlMember?->id,
                    'description' => 'Thu tiền mặt góp vốn lưu động quỹ tiền mặt HTX Mê Linh',
                    'status' => 'POSTED',
                    'payment_method' => 'CASH',
                ],
                [
                    'voucher_number' => 'PT-ML-2026-BH01',
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'BANK_112',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => 180000000,
                    'transaction_date' => '2026-10-20',
                    'category' => 'BAN_NONG_SAN',
                    'payer_payee' => 'Công ty Thực phẩm Xanh Hà Nội',
                    'member_id' => null,
                    'description' => 'Thu bán rau hữu cơ và hoa cúc Mê Linh đợt tháng 10/2026',
                    'status' => 'POSTED',
                    'payment_method' => 'BANK_TRANSFER',
                ],
                [
                    'voucher_number' => 'PC-ML-2026-VT01',
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => 'CASH_111',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => 60000000,
                    'transaction_date' => '2026-10-25',
                    'category' => 'MUA_VAT_TU',
                    'payer_payee' => 'Đại lý Vật tư Nông nghiệp Vĩnh Phúc',
                    'member_id' => null,
                    'description' => 'Chi mua phân hữu cơ và giống rau an toàn nhập kho HTX Mê Linh',
                    'status' => 'POSTED',
                    'payment_method' => 'CASH',
                ],
                [
                    'voucher_number' => 'PC-ML-2026-QL01',
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => 'CASH_111',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => 25000000,
                    'transaction_date' => '2026-11-05',
                    'category' => 'CHI_PHI_VAN_HANH',
                    'payer_payee' => 'Chi phí vận hành nhà lưới Mê Linh',
                    'member_id' => null,
                    'description' => 'Chi điện nước, bao bì và kiểm nghiệm mẫu rau an toàn Q4/2026',
                    'status' => 'POSTED',
                    'payment_method' => 'CASH',
                ],
                [
                    'voucher_number' => 'PT-ML-2026-DRAFT01',
                    'transaction_type' => 'INCOME',
                    'fund_channel' => 'BANK_112',
                    'counterparty_scope' => 'EXTERNAL_NON_MEMBER',
                    'amount' => 15000000,
                    'transaction_date' => '2026-12-18',
                    'category' => 'BAN_NONG_SAN',
                    'payer_payee' => 'Chuỗi Cửa hàng Sạch Thủ Đô',
                    'member_id' => null,
                    'description' => '[Nháp chờ duyệt] Thu tiền bán rau củ Mê Linh tuần 50',
                    'status' => 'DRAFT',
                    'payment_method' => 'BANK_TRANSFER',
                ],
            ];

            $journalService = app(JournalPostingService::class);
            // Temporarily ensure 2025-FY journals are inserted directly for closed period, 2026 via JournalPostingService
            $mlPeriod2025Id = DB::table('accounting_periods')
                ->where('cooperative_id', $mlId)
                ->where('period_code', '2025-FY')
                ->value('id');

            foreach ($mlCash as $mc) {
                $existing = DB::table('cash_transactions')
                    ->where('cooperative_id', $mlId)
                    ->where('voucher_number', $mc['voucher_number'])
                    ->first();
                $txId = $existing?->id ?: (string) Str::uuid();

                if (!$existing) {
                    DB::table('cash_transactions')->insert([
                        'id' => $txId,
                        'cooperative_id' => $mlId,
                        'voucher_number' => $mc['voucher_number'],
                        'transaction_number' => 'TXN-'.$mc['voucher_number'],
                        'transaction_type' => $mc['transaction_type'],
                        'fund_channel' => $mc['fund_channel'],
                        'counterparty_scope' => $mc['counterparty_scope'],
                        'amount' => $mc['amount'],
                        'transaction_date' => $mc['transaction_date'],
                        'category' => $mc['category'],
                        'payer_payee' => $mc['payer_payee'],
                        'member_id' => $mc['member_id'],
                        'description' => $mc['description'],
                        'status' => $mc['status'],
                        'evidence_reference' => json_encode(['payment_method' => $mc['payment_method']]),
                        'created_by' => $mlAccountantId,
                        'approved_by' => $mc['status'] === 'POSTED' ? $mlOwnerId : null,
                        'created_at' => $mc['transaction_date'].' 09:00:00',
                        'updated_at' => $mc['transaction_date'].' 10:00:00',
                    ]);
                }

                if ($mc['status'] === 'POSTED') {
                    $hasJe = DB::table('journal_entries')
                        ->where('cooperative_id', $mlId)
                        ->where('source_id', $txId)
                        ->exists();
                    if (!$hasJe) {
                        if (str_starts_with($mc['transaction_date'], '2025-')) {
                            // Direct balanced insert for closed 2025-FY
                            $jeId = (string) Str::uuid();
                            $cashAcc = $mc['fund_channel'] === 'BANK_112' ? '112' : '111';
                            DB::table('journal_entries')->insert([
                                'id' => $jeId,
                                'cooperative_id' => $mlId,
                                'fiscal_period_id' => $mlPeriod2025Id,
                                'entry_number' => 'JE-'.$mc['voucher_number'],
                                'posting_date' => $mc['transaction_date'],
                                'source_type' => 'CASH_TRANSACTION',
                                'source_id' => $txId,
                                'description' => $mc['description'],
                                'status' => 'POSTED',
                                'created_by' => $mlAccountantId,
                                'posted_by' => $mlAccountantId,
                                'created_at' => $mc['transaction_date'].' 10:00:00',
                                'updated_at' => $mc['transaction_date'].' 10:00:00',
                            ]);
                            DB::table('journal_lines')->insert([
                                [
                                    'id' => (string) Str::uuid(),
                                    'journal_entry_id' => $jeId,
                                    'account_code' => $cashAcc,
                                    'debit_amount' => $mc['amount'],
                                    'credit_amount' => 0,
                                    'member_id' => $mc['member_id'],
                                    'partner_scope' => $mc['counterparty_scope'],
                                    'created_at' => $mc['transaction_date'].' 10:00:00',
                                    'updated_at' => $mc['transaction_date'].' 10:00:00',
                                ],
                                [
                                    'id' => (string) Str::uuid(),
                                    'journal_entry_id' => $jeId,
                                    'account_code' => '411',
                                    'debit_amount' => 0,
                                    'credit_amount' => $mc['amount'],
                                    'member_id' => $mc['member_id'],
                                    'partner_scope' => $mc['counterparty_scope'],
                                    'created_at' => $mc['transaction_date'].' 10:00:00',
                                    'updated_at' => $mc['transaction_date'].' 10:00:00',
                                ],
                            ]);
                        } else {
                            $cashModel = CashTransactionModel::withoutTenantScope()->find($txId);
                            if ($cashModel) {
                                $journalService->postCashTransaction($cashModel);
                            }
                        }
                    }
                }
            }

            // 3. Receivables & Payables for HTX-MELINH-02 + matching opening journals
            $mlDebts = [
                [
                    'debt_code' => 'CN-ML-THU-2026-01',
                    'debt_type' => 'RECEIVABLE',
                    'counterparty_type' => 'MEMBER',
                    'counterparty_id' => $mlMember?->id,
                    'member_id' => $mlMember?->id,
                    'counterparty_name' => $mlMemberName,
                    'original_amount' => 12000000,
                    'outstanding_amount' => 12000000,
                    'due_date' => $today->copy()->addDays(20)->toDateString(),
                    'status' => 'OPEN',
                    'description' => 'Ứng vật tư phân bón hữu cơ cho xã viên HTX Mê Linh',
                    'je_dr' => '136',
                    'je_cr' => '511',
                    'scope' => 'INTERNAL_MEMBER',
                    'source_type' => 'STOCK_ISSUE',
                ],
                [
                    'debt_code' => 'CN-ML-TRA-2026-01',
                    'debt_type' => 'PAYABLE',
                    'counterparty_type' => 'SUPPLIER',
                    'counterparty_id' => null,
                    'member_id' => null,
                    'counterparty_name' => 'Công ty Giống Cây Trồng Miền Bắc',
                    'original_amount' => 25000000,
                    'outstanding_amount' => 25000000,
                    'due_date' => $today->copy()->subDays(15)->toDateString(),
                    'status' => 'OPEN',
                    'description' => 'Phải trả lô hạt giống rau hữu cơ nhập kho HTX Mê Linh',
                    'je_dr' => '152',
                    'je_cr' => '331',
                    'scope' => 'EXTERNAL_NON_MEMBER',
                    'source_type' => 'STOCK_RECEIPT',
                ],
            ];

            foreach ($mlDebts as $md) {
                $existingDebt = DB::table('receivable_payables')
                    ->where('cooperative_id', $mlId)
                    ->where('debt_code', $md['debt_code'])
                    ->first();
                $debtId = $existingDebt?->id ?: (string) Str::uuid();
                if (!$existingDebt) {
                    DB::table('receivable_payables')->insert([
                        'id' => $debtId,
                        'cooperative_id' => $mlId,
                        'debt_code' => $md['debt_code'],
                        'debt_type' => $md['debt_type'],
                        'counterparty_type' => $md['counterparty_type'],
                        'counterparty_id' => $md['counterparty_id'],
                        'counterparty_name' => $md['counterparty_name'],
                        'member_id' => $md['member_id'],
                        'original_amount' => $md['original_amount'],
                        'outstanding_amount' => $md['outstanding_amount'],
                        'due_date' => $md['due_date'],
                        'status' => $md['status'],
                        'description' => $md['description'],
                        'created_at' => '2026-10-15 09:00:00',
                        'updated_at' => '2026-10-15 09:00:00',
                    ]);
                }

                $journalService->postEntry(
                    cooperativeId: $mlId,
                    postingDate: '2026-10-15',
                    sourceType: $md['source_type'],
                    sourceId: $debtId,
                    description: "Ghi nhận công nợ [{$md['debt_code']}] - {$md['counterparty_name']}",
                    lines: [
                        ['account_code' => $md['je_dr'], 'debit_amount' => $md['original_amount'], 'credit_amount' => 0, 'member_id' => $md['member_id'], 'partner_scope' => $md['scope']],
                        ['account_code' => $md['je_cr'], 'debit_amount' => 0, 'credit_amount' => $md['original_amount'], 'member_id' => $md['member_id'], 'partner_scope' => $md['scope']],
                    ],
                    entryNumber: 'JE-'.$md['debt_code']
                );
            }

            $this->syncIncurredDatesAndSealClosedPeriods($mlId);
        });
    }

    private function syncIncurredDatesAndSealClosedPeriods(string $coopId): void
    {
        if (\Illuminate\Support\Facades\Schema::hasColumn('receivable_payables', 'incurred_date')) {
            $driver = DB::connection()->getDriverName();
            if ($driver === 'pgsql') {
                DB::statement('UPDATE receivable_payables SET incurred_date = CAST(created_at AS DATE) WHERE cooperative_id = ? AND created_at IS NOT NULL', [$coopId]);
            } else {
                DB::statement('UPDATE receivable_payables SET incurred_date = DATE(created_at) WHERE cooperative_id = ? AND created_at IS NOT NULL', [$coopId]);
            }
        }

        if (!\Illuminate\Support\Facades\Schema::hasTable('accounting_period_balances')) {
            return;
        }

        /** @var \Modules\Finance\Application\Services\AccountingPeriodService $periodService */
        $periodService = app(\Modules\Finance\Application\Services\AccountingPeriodService::class);
        $closedPeriods = \Modules\Finance\Infrastructure\Persistence\Models\AccountingPeriodModel::withoutTenantScope()
            ->where('cooperative_id', $coopId)
            ->where('status', 'CLOSED')
            ->orderBy('start_date')
            ->get();

        foreach ($closedPeriods as $period) {
            $hash = $periodService->sealPeriodBalances($period);
            $closingEntryId = DB::table('journal_entries')
                ->where('cooperative_id', $coopId)
                ->where('source_type', 'YEAR_END_CLOSING')
                ->whereDate('posting_date', $period->end_date->format('Y-m-d'))
                ->value('id');

            $period->update([
                'snapshot_hash' => $hash,
                'closing_journal_entry_id' => $closingEntryId ?: $period->closing_journal_entry_id,
            ]);
        }
    }
}
