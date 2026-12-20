<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class HistoricalFullLifecycleSeeder extends Seeder
{
    public function run(): void
    {
        $coopId = 'a60ccf85-7301-43f7-b6d3-b25f72c75b78';
        if (!DB::table('cooperatives')->where('id', $coopId)->exists()) {
            return;
        }

        $owner = DB::table('users')->where('cooperative_id', $coopId)->where('username', 'admin_htx')->first()
            ?: DB::table('users')->where('cooperative_id', $coopId)->first();
        $accountant = DB::table('users')->where('cooperative_id', $coopId)->where('username', 'ketoan01')->first() ?: $owner;
        $storekeeper = DB::table('users')->where('cooperative_id', $coopId)->where('username', 'thukho01')->first() ?: $owner;

        $warehouse = DB::table('warehouses')->where('cooperative_id', $coopId)->where('warehouse_code', 'KHO-TT-01')->first()
            ?: DB::table('warehouses')->where('cooperative_id', $coopId)->first();
        if (!$warehouse) {
            return;
        }

        $matPhan01 = DB::table('materials')->where('cooperative_id', $coopId)->where('sku', 'MAT-PHAN-01')->first();
        $matPhan02 = DB::table('materials')->where('cooperative_id', $coopId)->where('sku', 'MAT-PHAN-02')->first();
        $matBvtv01 = DB::table('materials')->where('cooperative_id', $coopId)->where('sku', 'MAT-BVTV-01')->first();
        $toolKeo = DB::table('materials')->where('cooperative_id', $coopId)->where('sku', 'TOOL-KEOTIA-01')->first();
        $toolButDo = DB::table('materials')->where('cooperative_id', $coopId)->where('sku', 'TOOL-BUTDO-01')->first();
        if (!$matPhan01 || !$matPhan02 || !$matBvtv01) {
            return;
        }

        $unit = DB::table('production_units')->where('cooperative_id', $coopId)->orderBy('unit_code')->first();
        if (!$unit) {
            return;
        }

        $assignments = DB::table('member_plot_assignments')
            ->join('members', 'members.id', '=', 'member_plot_assignments.member_id')
            ->join('farm_plots', 'farm_plots.id', '=', 'member_plot_assignments.plot_id')
            ->where('members.cooperative_id', $coopId)
            ->orderBy('members.member_code')
            ->select(
                'member_plot_assignments.member_id',
                'member_plot_assignments.plot_id',
                'members.member_code',
                'members.identity_information',
                'farm_plots.plot_code',
                'farm_plots.area'
            )
            ->get();

        $members = DB::table('members')
            ->where('cooperative_id', $coopId)
            ->where('status', 'ACTIVE')
            ->orderBy('member_code')
            ->limit(6)
            ->get();

        if ($assignments->count() < 2 || $members->count() < 2) {
            return;
        }

        $a1 = $assignments[0];
        $a2 = $assignments[1];
        $a1Info = json_decode((string) $a1->identity_information, true) ?: [];
        $a2Info = json_decode((string) $a2->identity_information, true) ?: [];
        $a1Name = $a1Info['full_name'] ?? 'Xã viên 1';
        $a2Name = $a2Info['full_name'] ?? 'Xã viên 2';

        $ownerId = $owner?->id;
        $accountantId = $accountant?->id;
        $storekeeperId = $storekeeper?->id;

        DB::transaction(function () use (
            $coopId,
            $ownerId,
            $accountantId,
            $storekeeperId,
            $warehouse,
            $matPhan01,
            $matPhan02,
            $matBvtv01,
            $toolKeo,
            $toolButDo,
            $unit,
            $a1,
            $a2,
            $a1Name,
            $a2Name,
            $members
        ) {
            // =========================================================
            // 1. ACCOUNTING PERIODS (2023-FY, 2024-Q1..Q4, 2025-Q1..Q3 CLOSED)
            // =========================================================
            $periodDefs = [
                ['code' => '2023-FY', 'start' => '2023-01-01', 'end' => '2023-12-31', 'status' => 'CLOSED', 'closed_at' => '2024-01-15 17:00:00'],
                ['code' => '2024-Q1', 'start' => '2024-01-01', 'end' => '2024-03-31', 'status' => 'CLOSED', 'closed_at' => '2024-04-10 17:00:00'],
                ['code' => '2024-Q2', 'start' => '2024-04-01', 'end' => '2024-06-30', 'status' => 'CLOSED', 'closed_at' => '2024-07-10 17:00:00'],
                ['code' => '2024-Q3', 'start' => '2024-07-01', 'end' => '2024-09-30', 'status' => 'CLOSED', 'closed_at' => '2024-10-10 17:00:00'],
                ['code' => '2024-Q4', 'start' => '2024-10-01', 'end' => '2024-12-31', 'status' => 'CLOSED', 'closed_at' => '2025-01-15 17:00:00'],
                ['code' => '2025-Q1', 'start' => '2025-01-01', 'end' => '2025-03-31', 'status' => 'CLOSED', 'closed_at' => '2025-04-10 17:00:00'],
                ['code' => '2025-Q2', 'start' => '2025-04-01', 'end' => '2025-06-30', 'status' => 'CLOSED', 'closed_at' => '2025-07-10 17:00:00'],
                ['code' => '2025-Q3', 'start' => '2025-07-01', 'end' => '2025-09-30', 'status' => 'CLOSED', 'closed_at' => '2025-10-10 17:00:00'],
            ];

            $periodIds = [];
            foreach ($periodDefs as $p) {
                $existing = DB::table('accounting_periods')
                    ->where('cooperative_id', $coopId)
                    ->where('period_code', $p['code'])
                    ->first();
                if ($existing) {
                    $periodIds[$p['code']] = $existing->id;
                } else {
                    $pid = (string) Str::uuid();
                    DB::table('accounting_periods')->insert([
                        'id' => $pid,
                        'cooperative_id' => $coopId,
                        'period_code' => $p['code'],
                        'start_date' => $p['start'],
                        'end_date' => $p['end'],
                        'status' => $p['status'],
                        'closed_by' => $accountantId,
                        'closed_at' => $p['closed_at'],
                        'created_at' => $p['start'].' 08:00:00',
                        'updated_at' => $p['closed_at'],
                    ]);
                    $periodIds[$p['code']] = $pid;
                }
            }

            // Helper to insert cash + journal entry atomically & idempotently
            $ensureCashAndJournal = function (array $tx, array $lines = [], ?string $periodKey = null) use ($coopId, $accountantId, $ownerId, $periodIds) {
                $existingTx = DB::table('cash_transactions')
                    ->where('cooperative_id', $coopId)
                    ->where('voucher_number', $tx['voucher_number'])
                    ->first();

                if ($existingTx) {
                    $txId = $existingTx->id;
                } else {
                    $txId = $tx['id'] ?? (string) Str::uuid();
                    DB::table('cash_transactions')->insert([
                        'id' => $txId,
                        'cooperative_id' => $coopId,
                        'voucher_number' => $tx['voucher_number'],
                        'transaction_number' => $tx['transaction_number'] ?? ('TXN-'.$tx['voucher_number']),
                        'transaction_type' => $tx['transaction_type'],
                        'amount' => $tx['amount'],
                        'transaction_date' => $tx['transaction_date'],
                        'category' => $tx['category'],
                        'description' => $tx['description'],
                        'payer_payee' => $tx['payer_payee'],
                        'member_id' => $tx['member_id'] ?? null,
                        'evidence_reference' => isset($tx['evidence_reference']) ? json_encode($tx['evidence_reference']) : null,
                        'status' => $tx['status'] ?? 'POSTED',
                        'reversal_of_id' => $tx['reversal_of_id'] ?? null,
                        'fund_channel' => $tx['fund_channel'] ?? 'CASH_111',
                        'counterparty_scope' => $tx['counterparty_scope'] ?? (!empty($tx['member_id']) ? 'INTERNAL_MEMBER' : 'EXTERNAL_NON_MEMBER'),
                        'created_by' => $accountantId,
                        'approved_by' => $ownerId,
                        'created_at' => $tx['transaction_date'].' 09:00:00',
                        'updated_at' => $tx['transaction_date'].' 10:00:00',
                    ]);
                }

                if (!empty($lines)) {
                    $entryNumber = 'GL-'.$tx['voucher_number'];
                    $existsEntry = DB::table('journal_entries')
                        ->where('cooperative_id', $coopId)
                        ->where('entry_number', $entryNumber)
                        ->exists();
                    if (!$existsEntry) {
                        $jeId = (string) Str::uuid();
                        DB::table('journal_entries')->insert([
                            'id' => $jeId,
                            'cooperative_id' => $coopId,
                            'fiscal_period_id' => $periodKey && isset($periodIds[$periodKey]) ? $periodIds[$periodKey] : null,
                            'entry_number' => $entryNumber,
                            'posting_date' => $tx['transaction_date'],
                            'source_type' => $tx['source_type'] ?? 'CASH_TRANSACTION',
                            'source_id' => $txId,
                            'description' => $tx['description'],
                            'status' => 'POSTED',
                            'created_by' => $accountantId,
                            'posted_by' => $accountantId,
                            'created_at' => $tx['transaction_date'].' 10:00:00',
                            'updated_at' => $tx['transaction_date'].' 10:00:00',
                        ]);
                        foreach ($lines as $l) {
                            DB::table('journal_lines')->insert([
                                'id' => (string) Str::uuid(),
                                'journal_entry_id' => $jeId,
                                'account_code' => $l['account_code'],
                                'debit_amount' => $l['debit_amount'],
                                'credit_amount' => $l['credit_amount'],
                                'member_id' => $tx['member_id'] ?? null,
                                'partner_scope' => $l['partner_scope'] ?? ($tx['counterparty_scope'] ?? 'EXTERNAL_NON_MEMBER'),
                                'created_at' => $tx['transaction_date'].' 10:00:00',
                                'updated_at' => $tx['transaction_date'].' 10:00:00',
                            ]);
                        }
                    }
                }

                return $txId;
            };

            // Helper to insert crop season idempotently by name
            $ensureSeason = function (array $s) use ($unit) {
                $existing = DB::table('crop_seasons')
                    ->where('production_unit_id', $unit->id)
                    ->where('name', $s['name'])
                    ->first();
                if ($existing) {
                    return $existing->id;
                }
                $id = (string) Str::uuid();
                DB::table('crop_seasons')->insert([
                    'id' => $id,
                    'production_unit_id' => $unit->id,
                    'name' => $s['name'],
                    'crop' => $s['crop'] ?? 'Ớt Chuông Sweet Palermo Đỏ Đà Lạt',
                    'start_date' => $s['start_date'],
                    'expected_end_date' => $s['expected_end_date'],
                    'actual_end_date' => $s['actual_end_date'],
                    'status' => 'COMPLETED',
                    'logbook_status' => 'FROZEN',
                    'logbook_frozen_at' => $s['actual_end_date'].' 17:00:00',
                    'logbook_final_hash' => hash('sha256', $s['name']),
                    'puc_quota_kg' => $s['puc_quota_kg'],
                    'current_growth_stage' => 'HARVEST_COMPLETED',
                    'plan_information' => json_encode($s['plan_information'] ?? []),
                    'created_at' => $s['start_date'].' 08:00:00',
                    'updated_at' => $s['actual_end_date'].' 17:00:00',
                ]);

                return $id;
            };

            // =========================================================
            // 2. HISTORICAL CROP SEASONS 2023 & 2024 + EXISTING 2025
            // =========================================================
            $season2023Id = $ensureSeason([
                'name' => 'Vụ Ớt chuông Palermo Khởi Nghiệp 2023 (Đã Quyết Toán)',
                'start_date' => '2023-02-01',
                'expected_end_date' => '2023-09-30',
                'actual_end_date' => '2023-09-25',
                'puc_quota_kg' => 14000,
                'plan_information' => ['target_yield_kg' => 13500, 'budget' => 95000000],
            ]);

            $season2024DxId = $ensureSeason([
                'name' => 'Vụ Đông Xuân 2024 (Ớt chuông Palermo - Đã Quyết Toán)',
                'start_date' => '2024-01-15',
                'expected_end_date' => '2024-05-30',
                'actual_end_date' => '2024-05-28',
                'puc_quota_kg' => 16000,
                'plan_information' => ['target_yield_kg' => 15200, 'budget' => 115000000],
            ]);

            $season2024HtId = $ensureSeason([
                'name' => 'Vụ Hè Thu 2024 (Ớt chuông Palermo Vàng - Đã Quyết Toán)',
                'crop' => 'Ớt Chuông Sweet Palermo Vàng Đà Lạt',
                'start_date' => '2024-06-15',
                'expected_end_date' => '2024-11-30',
                'actual_end_date' => '2024-11-26',
                'puc_quota_kg' => 17500,
                'plan_information' => ['target_yield_kg' => 16800, 'budget' => 128000000],
            ]);

            // Existing 2025 completed seasons
            $season2025HtId = '51dcc013-6505-4072-ba4f-b0ba857c7508';
            $season2025TdId = '75cb2d98-9724-471e-ab41-3d06b1d3a091';

            $historicalSeasons = [
                ['id' => $season2023Id, 'plant' => '2023-02-02', 'hStart' => '2023-06-01', 'hEnd' => '2023-09-25'],
                ['id' => $season2024DxId, 'plant' => '2024-01-16', 'hStart' => '2024-04-15', 'hEnd' => '2024-05-28'],
                ['id' => $season2024HtId, 'plant' => '2024-06-16', 'hStart' => '2024-09-20', 'hEnd' => '2024-11-26'],
            ];

            foreach ($historicalSeasons as $hs) {
                foreach ([$a1, $a2] as $idx => $a) {
                    $existsPlot = DB::table('crop_season_plots')
                        ->where('crop_season_id', $hs['id'])
                        ->where('plot_id', $a->plot_id)
                        ->exists();
                    if (!$existsPlot) {
                        DB::table('crop_season_plots')->insert([
                            'id' => (string) Str::uuid(),
                            'crop_season_id' => $hs['id'],
                            'plot_id' => $a->plot_id,
                            'member_id' => $a->member_id,
                            'allocated_area' => $a->area ?: 2500,
                            'crop_variety' => 'Sweet Palermo F1',
                            'planting_date' => $hs['plant'],
                            'expected_harvest_start' => $hs['hStart'],
                            'expected_harvest_end' => $hs['hEnd'],
                            'target_yield_kg' => $idx === 0 ? 7500 : 6200,
                            'actual_harvested_kg' => $idx === 0 ? 7650 : 6100,
                            'status' => 'COMPLETED',
                            'created_at' => $hs['plant'].' 08:00:00',
                            'updated_at' => $hs['hEnd'].' 17:00:00',
                        ]);
                    }
                }

                // BOM items per historical season
                $bomItems = [
                    ['mat' => $matPhan01, 'phase' => 'Bón lót & Bón thúc', 'rate' => 0.015, 'planned' => 50, 'issued' => 48, 'price' => 250000],
                    ['mat' => $matPhan02, 'phase' => 'Nuôi trái & Tạo ngọt', 'rate' => 0.008, 'planned' => 25, 'issued' => 24, 'price' => 420000],
                    ['mat' => $matBvtv01, 'phase' => 'Phòng trừ sinh học IPM', 'rate' => 0.004, 'planned' => 15, 'issued' => 14, 'price' => 310000],
                ];
                foreach ($bomItems as $b) {
                    $existsBom = DB::table('crop_season_boms')
                        ->where('crop_season_id', $hs['id'])
                        ->where('material_id', $b['mat']->id)
                        ->exists();
                    if (!$existsBom) {
                        DB::table('crop_season_boms')->insert([
                            'id' => (string) Str::uuid(),
                            'crop_season_id' => $hs['id'],
                            'material_id' => $b['mat']->id,
                            'stage_phase' => $b['phase'],
                            'standard_rate_per_sqm' => $b['rate'],
                            'planned_quantity' => $b['planned'],
                            'issued_quantity' => $b['issued'],
                            'estimated_unit_price' => $b['price'],
                            'estimated_total_cost' => $b['planned'] * $b['price'],
                            'notes' => 'Định mức chuẩn quy trình HTX đã hoàn tất đối soát',
                            'created_at' => $hs['plant'].' 08:00:00',
                            'updated_at' => $hs['hEnd'].' 17:00:00',
                        ]);
                    }
                }
            }

            // =========================================================
            // 3. HISTORICAL WAREHOUSE RECEIPTS, ISSUES, STOCK COUNTS & RECONCILIATIONS (2023, 2024, 2025)
            // =========================================================
            $ensureReceipt = function (array $r) use ($coopId, $warehouse, $storekeeperId, $ownerId) {
                $existing = DB::table('stock_receipts')
                    ->where('cooperative_id', $coopId)
                    ->where('receipt_number', $r['receipt_number'])
                    ->first();
                if ($existing) {
                    return $existing->id;
                }
                $rid = (string) Str::uuid();
                DB::table('stock_receipts')->insert([
                    'id' => $rid,
                    'cooperative_id' => $coopId,
                    'warehouse_id' => $warehouse->id,
                    'receipt_number' => $r['receipt_number'],
                    'supplier_information' => json_encode(['supplier_name' => $r['supplier_name'], 'invoice_no' => $r['invoice_no']]),
                    'receipt_date' => $r['receipt_date'],
                    'status' => 'APPROVED',
                    'total_amount' => $r['total_amount'],
                    'payment_mode' => $r['payment_mode'],
                    'kcs_inspection' => json_encode(['passed' => true, 'inspector' => 'KCS_TANTIEN']),
                    'created_by' => $storekeeperId,
                    'approved_by' => $ownerId,
                    'created_at' => $r['receipt_date'].' 08:30:00',
                    'updated_at' => $r['receipt_date'].' 10:00:00',
                ]);
                foreach ($r['lines'] as $l) {
                    DB::table('stock_receipt_lines')->insert([
                        'id' => (string) Str::uuid(),
                        'stock_receipt_id' => $rid,
                        'material_id' => $l['material_id'],
                        'quantity' => $l['quantity'],
                        'unit_price' => $l['unit_price'],
                        'batch_code' => $l['batch_code'],
                        'expiry_date' => $l['expiry_date'],
                        'line_amount' => $l['quantity'] * $l['unit_price'],
                        'created_at' => $r['receipt_date'].' 08:30:00',
                        'updated_at' => $r['receipt_date'].' 08:30:00',
                    ]);
                }

                return $rid;
            };

            $ensureIssue = function (array $iss) use ($coopId, $warehouse, $storekeeperId, $ownerId) {
                $existing = DB::table('stock_issues')
                    ->where('cooperative_id', $coopId)
                    ->where('issue_number', $iss['issue_number'])
                    ->first();
                if ($existing) {
                    return $existing->id;
                }
                $iid = (string) Str::uuid();
                DB::table('stock_issues')->insert([
                    'id' => $iid,
                    'cooperative_id' => $coopId,
                    'warehouse_id' => $warehouse->id,
                    'issue_number' => $iss['issue_number'],
                    'issue_date' => $iss['issue_date'],
                    'member_id' => $iss['member_id'],
                    'crop_season_id' => $iss['crop_season_id'],
                    'purpose' => $iss['purpose'],
                    'status' => 'APPROVED',
                    'total_amount' => $iss['total_amount'],
                    'is_credit' => true,
                    'packaging_returned_status' => $iss['packaging_returned_status'] ?? 'RETURNED',
                    'empty_bottles_expected' => $iss['empty_bottles_expected'] ?? 0,
                    'empty_bottles_returned' => $iss['empty_bottles_returned'] ?? 0,
                    'fund_channel' => 'CASH_111',
                    'created_by' => $storekeeperId,
                    'approved_by' => $ownerId,
                    'created_at' => $iss['issue_date'].' 08:30:00',
                    'updated_at' => $iss['issue_date'].' 10:00:00',
                ]);
                foreach ($iss['lines'] as $l) {
                    DB::table('stock_issue_lines')->insert([
                        'id' => (string) Str::uuid(),
                        'stock_issue_id' => $iid,
                        'material_id' => $l['material_id'],
                        'quantity' => $l['quantity'],
                        'unit_price' => $l['unit_price'],
                        'batch_code' => $l['batch_code'],
                        'line_amount' => $l['quantity'] * $l['unit_price'],
                        'created_at' => $iss['issue_date'].' 08:30:00',
                        'updated_at' => $iss['issue_date'].' 08:30:00',
                    ]);
                }

                return $iid;
            };

            // Receipts 2023, 2024, Q1-2025
            $pnk2023 = $ensureReceipt([
                'receipt_number' => 'PNK-2023-001',
                'supplier_name' => 'Công ty TNHH Phân Bón Sinh Học Bio-Grow',
                'invoice_no' => 'HD-BG-2023-018',
                'receipt_date' => '2023-01-15',
                'total_amount' => 65000000,
                'payment_mode' => 'CREDIT_PAYABLE',
                'lines' => [
                    ['material_id' => $matPhan01->id, 'quantity' => 120, 'unit_price' => 250000, 'batch_code' => 'LOT-BG-2023-01', 'expiry_date' => '2025-01-15'],
                    ['material_id' => $matPhan02->id, 'quantity' => 50, 'unit_price' => 420000, 'batch_code' => 'LOT-HC-2023-01', 'expiry_date' => '2025-06-30'],
                    ['material_id' => $matBvtv01->id, 'quantity' => 45, 'unit_price' => 311111, 'batch_code' => 'LOT-NEEM-2023-01', 'expiry_date' => '2024-12-31'],
                ],
            ]);

            $pnk2024a = $ensureReceipt([
                'receipt_number' => 'PNK-2024-001',
                'supplier_name' => 'Công ty Vật tư Nông nghiệp Lâm Đồng Xanh',
                'invoice_no' => 'HD-LDX-2024-042',
                'receipt_date' => '2024-01-10',
                'total_amount' => 78500000,
                'payment_mode' => 'CREDIT_PAYABLE',
                'lines' => [
                    ['material_id' => $matPhan01->id, 'quantity' => 150, 'unit_price' => 250000, 'batch_code' => 'LOT-BG-2024-01', 'expiry_date' => '2026-01-10'],
                    ['material_id' => $matPhan02->id, 'quantity' => 60, 'unit_price' => 420000, 'batch_code' => 'LOT-HC-2024-01', 'expiry_date' => '2026-06-30'],
                    ['material_id' => $matBvtv01->id, 'quantity' => 50, 'unit_price' => 316000, 'batch_code' => 'LOT-NEEM-2024-01', 'expiry_date' => '2025-12-31'],
                ],
            ]);

            $pnk2024b = $ensureReceipt([
                'receipt_number' => 'PNK-2024-002',
                'supplier_name' => 'Công ty TNHH BVTV Sinh học Bảo Vệ Mùa Màng',
                'invoice_no' => 'HD-BVMM-2024-109',
                'receipt_date' => '2024-06-05',
                'total_amount' => 44000000,
                'payment_mode' => 'BANK_112',
                'lines' => [
                    ['material_id' => $matPhan02->id, 'quantity' => 50, 'unit_price' => 420000, 'batch_code' => 'LOT-HC-2024-02', 'expiry_date' => '2026-12-31'],
                    ['material_id' => $matBvtv01->id, 'quantity' => 74, 'unit_price' => 310810, 'batch_code' => 'LOT-NEEM-2024-02', 'expiry_date' => '2026-06-30'],
                ],
            ]);

            $pnk2025q1 = $ensureReceipt([
                'receipt_number' => 'PNK-2025-Q1-01',
                'supplier_name' => 'Công ty TNHH Phân Bón Haifa Việt Nam',
                'invoice_no' => 'HD-HF-2025-008',
                'receipt_date' => '2025-01-20',
                'total_amount' => 38500000,
                'payment_mode' => 'CREDIT_PAYABLE',
                'lines' => [
                    ['material_id' => $matPhan02->id, 'quantity' => 55, 'unit_price' => 420000, 'batch_code' => 'LOT-HC-2025-01', 'expiry_date' => '2027-01-20'],
                    ['material_id' => $matBvtv01->id, 'quantity' => 50, 'unit_price' => 308000, 'batch_code' => 'LOT-NEEM-2025-01', 'expiry_date' => '2027-01-20'],
                ],
            ]);

            // Issues 2023 & 2024 & 2025 Q1
            $ensureIssue([
                'issue_number' => 'PXK-2023-001',
                'issue_date' => '2023-02-05',
                'member_id' => $a1->member_id,
                'crop_season_id' => $season2023Id,
                'purpose' => "Xuất nợ vật tư vụ 2023 cho {$a1Name}",
                'total_amount' => 22540000,
                'empty_bottles_expected' => 8,
                'empty_bottles_returned' => 8,
                'lines' => [
                    ['material_id' => $matPhan01->id, 'quantity' => 48, 'unit_price' => 250000, 'batch_code' => 'LOT-BG-2023-01'],
                    ['material_id' => $matPhan02->id, 'quantity' => 18, 'unit_price' => 420000, 'batch_code' => 'LOT-HC-2023-01'],
                    ['material_id' => $matBvtv01->id, 'quantity' => 9, 'unit_price' => 331111, 'batch_code' => 'LOT-NEEM-2023-01'],
                ],
            ]);

            $ensureIssue([
                'issue_number' => 'PXK-2023-002',
                'issue_date' => '2023-02-08',
                'member_id' => $a2->member_id,
                'crop_season_id' => $season2023Id,
                'purpose' => "Xuất nợ vật tư vụ 2023 cho {$a2Name}",
                'total_amount' => 11460000,
                'empty_bottles_expected' => 5,
                'empty_bottles_returned' => 5,
                'lines' => [
                    ['material_id' => $matPhan01->id, 'quantity' => 26, 'unit_price' => 250000, 'batch_code' => 'LOT-BG-2023-01'],
                    ['material_id' => $matPhan02->id, 'quantity' => 8, 'unit_price' => 420000, 'batch_code' => 'LOT-HC-2023-01'],
                    ['material_id' => $matBvtv01->id, 'quantity' => 5, 'unit_price' => 320000, 'batch_code' => 'LOT-NEEM-2023-01'],
                ],
            ]);

            $ensureIssue([
                'issue_number' => 'PXK-2024-001',
                'issue_date' => '2024-01-20',
                'member_id' => $a1->member_id,
                'crop_season_id' => $season2024DxId,
                'purpose' => "Xuất nợ phân bón & BVTV Vụ Đông Xuân 2024 cho {$a1Name}",
                'total_amount' => 25200000,
                'empty_bottles_expected' => 10,
                'empty_bottles_returned' => 10,
                'lines' => [
                    ['material_id' => $matPhan01->id, 'quantity' => 52, 'unit_price' => 250000, 'batch_code' => 'LOT-BG-2024-01'],
                    ['material_id' => $matPhan02->id, 'quantity' => 20, 'unit_price' => 420000, 'batch_code' => 'LOT-HC-2024-01'],
                    ['material_id' => $matBvtv01->id, 'quantity' => 12, 'unit_price' => 316667, 'batch_code' => 'LOT-NEEM-2024-01'],
                ],
            ]);

            $ensureIssue([
                'issue_number' => 'PXK-2024-002',
                'issue_date' => '2024-06-22',
                'member_id' => $a2->member_id,
                'crop_season_id' => $season2024HtId,
                'purpose' => "Xuất nợ vật tư Vụ Hè Thu 2024 cho {$a2Name}",
                'total_amount' => 19800000,
                'empty_bottles_expected' => 6,
                'empty_bottles_returned' => 6,
                'lines' => [
                    ['material_id' => $matPhan02->id, 'quantity' => 30, 'unit_price' => 420000, 'batch_code' => 'LOT-HC-2024-02'],
                    ['material_id' => $matBvtv01->id, 'quantity' => 23, 'unit_price' => 313043, 'batch_code' => 'LOT-NEEM-2024-02'],
                ],
            ]);

            // Farming logs for 2023 & 2024 seasons so 3-way reconciliation matches
            $historicalLogs = [
                ['season' => $season2023Id, 'plot' => $a1->plot_id, 'mat' => $matPhan01->id, 'qty' => 46, 'unit' => 'bao_25kg', 'date' => '2023-02-14', 'type' => 'FERTILIZING', 'desc' => 'Bón lót phân trùn quế vụ Khởi Nghiệp 2023'],
                ['season' => $season2023Id, 'plot' => $a1->plot_id, 'mat' => $matPhan02->id, 'qty' => 24, 'unit' => 'bao_25kg', 'date' => '2023-04-12', 'type' => 'FERTILIZING', 'desc' => 'Bón thúc Cal-Mag giai đoạn đậu trái vụ 2023'],
                ['season' => $season2023Id, 'plot' => $a2->plot_id, 'mat' => $matBvtv01->id, 'qty' => 14, 'unit' => 'chai_1L', 'date' => '2023-05-08', 'type' => 'PESTICIDE_SPRAYING', 'desc' => 'Phun Neem Oil phòng rầy mềm & bọ trĩ vụ 2023'],
                ['season' => $season2024DxId, 'plot' => $a1->plot_id, 'mat' => $matPhan01->id, 'qty' => 48, 'unit' => 'bao_25kg', 'date' => '2024-01-25', 'type' => 'FERTILIZING', 'desc' => 'Bón lót Hữu cơ Bio-Grow Vụ Đông Xuân 2024'],
                ['season' => $season2024DxId, 'plot' => $a1->plot_id, 'mat' => $matPhan02->id, 'qty' => 20, 'unit' => 'bao_25kg', 'date' => '2024-03-10', 'type' => 'FERTILIZING', 'desc' => 'Tưới nhỏ giọt Cal-Mag Israel Vụ Đông Xuân 2024'],
                ['season' => $season2024DxId, 'plot' => $a2->plot_id, 'mat' => $matBvtv01->id, 'qty' => 12, 'unit' => 'chai_1L', 'date' => '2024-04-02', 'type' => 'PESTICIDE_SPRAYING', 'desc' => 'Phòng trừ sâu tơ & nhện đỏ Vụ Đông Xuân 2024'],
                ['season' => $season2024HtId, 'plot' => $a2->plot_id, 'mat' => $matPhan02->id, 'qty' => 28, 'unit' => 'bao_25kg', 'date' => '2024-07-05', 'type' => 'FERTILIZING', 'desc' => 'Chăm sóc nuôi trái Vụ Hè Thu 2024'],
                ['season' => $season2024HtId, 'plot' => $a2->plot_id, 'mat' => $matBvtv01->id, 'qty' => 22, 'unit' => 'chai_1L', 'date' => '2024-08-18', 'type' => 'PESTICIDE_SPRAYING', 'desc' => 'Xử lý IPM sinh học Neem Oil Vụ Hè Thu 2024'],
            ];
            foreach ($historicalLogs as $hl) {
                $existsLog = DB::table('farming_logs')
                    ->where('crop_season_id', $hl['season'])
                    ->where('activity_date', $hl['date'])
                    ->where('material_id', $hl['mat'])
                    ->exists();
                if (!$existsLog) {
                    DB::table('farming_logs')->insert([
                        'id' => (string) Str::uuid(),
                        'crop_season_id' => $hl['season'],
                        'plot_id' => $hl['plot'],
                        'activity_type' => $hl['type'],
                        'activity_date' => $hl['date'],
                        'description' => $hl['desc'],
                        'material_id' => $hl['mat'],
                        'quantity_applied' => $hl['qty'],
                        'unit' => $hl['unit'],
                        'phi_days' => $hl['type'] === 'PESTICIDE_SPRAYING' ? 3 : 0,
                        'is_phi_cleared' => true,
                        'status' => 'APPROVED',
                        'is_external_purchase' => false,
                        'performed_by' => $storekeeperId ?: $ownerId,
                        'verified_by' => $ownerId,
                        'verified_at' => $hl['date'].' 16:00:00',
                        'hash_sha256' => hash('sha256', $hl['season'].'|'.$hl['date'].'|'.$hl['desc']),
                        'created_at' => $hl['date'].' 08:00:00',
                        'updated_at' => $hl['date'].' 16:00:00',
                    ]);
                }
            }

            // Historical Stock Counts (2023 & 2024)
            $stockCounts = [
                ['num' => 'KK-2023-FY', 'date' => '2023-12-28', 'reason' => 'Kiểm kê cuối năm tài chính 2023 đối chiếu tồn kho và thẻ kho 02-VT'],
                ['num' => 'KK-2024-Q2', 'date' => '2024-06-30', 'reason' => 'Kiểm kê giữa niên độ 2024 sau kết thúc vụ Đông Xuân'],
                ['num' => 'KK-2024-FY', 'date' => '2024-12-29', 'reason' => 'Kiểm kê cuối năm tài chính 2024 phục vụ lập BCTC TT 71/2024'],
            ];
            foreach ($stockCounts as $sc) {
                $existingSc = DB::table('stock_counts')
                    ->where('cooperative_id', $coopId)
                    ->where('count_number', $sc['num'])
                    ->first();
                if (!$existingSc) {
                    $scId = (string) Str::uuid();
                    DB::table('stock_counts')->insert([
                        'id' => $scId,
                        'cooperative_id' => $coopId,
                        'count_number' => $sc['num'],
                        'count_date' => $sc['date'],
                        'scope' => json_encode(['warehouse_id' => $warehouse->id, 'categories' => ['FERTILIZER', 'PESTICIDE']]),
                        'status' => 'COMPLETED',
                        'reason' => $sc['reason'],
                        'created_by' => $storekeeperId,
                        'approved_by' => $ownerId,
                        'created_at' => $sc['date'].' 14:00:00',
                        'updated_at' => $sc['date'].' 17:00:00',
                    ]);
                    DB::table('stock_count_lines')->insert([
                        [
                            'id' => (string) Str::uuid(),
                            'stock_count_id' => $scId,
                            'material_id' => $matPhan01->id,
                            'expected_quantity' => 50,
                            'actual_quantity' => 50,
                            'difference' => 0,
                            'reason' => 'Khớp sổ thẻ kho',
                        ],
                        [
                            'id' => (string) Str::uuid(),
                            'stock_count_id' => $scId,
                            'material_id' => $matBvtv01->id,
                            'expected_quantity' => 24,
                            'actual_quantity' => 23,
                            'difference' => -1,
                            'reason' => 'Hao hụt 1 chai móp vỏ khi bốc xếp',
                        ],
                    ]);
                }
            }

            // Historical durable tool records (2023 returned & 2024 in-use)
            if ($toolKeo && !DB::table('member_tool_trackings')->where('cooperative_id', $coopId)->where('serial_number', 'SN-SABOTEN-2023-HIST')->exists()) {
                DB::table('member_tool_trackings')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'member_id' => $a1->member_id,
                    'farm_plot_id' => $a1->plot_id,
                    'material_id' => $toolKeo->id,
                    'serial_number' => 'SN-SABOTEN-2023-HIST',
                    'quantity' => 2,
                    'status' => 'RETURNED',
                    'assigned_date' => '2023-02-10',
                    'returned_date' => '2023-10-05',
                    'note' => 'Đã thu hồi & bảo dưỡng sau vụ Khởi Nghiệp 2023 (TK 005)',
                    'created_by' => $storekeeperId,
                    'calibration_status' => 'CALIBRATED',
                    'created_at' => '2023-02-10 09:00:00',
                    'updated_at' => '2023-10-05 16:00:00',
                ]);
            }
            if ($toolButDo && !DB::table('member_tool_trackings')->where('cooperative_id', $coopId)->where('serial_number', 'SN-HANNA-2024-HIST')->exists()) {
                DB::table('member_tool_trackings')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'member_id' => $a2->member_id,
                    'farm_plot_id' => $a2->plot_id,
                    'material_id' => $toolButDo->id,
                    'serial_number' => 'SN-HANNA-2024-HIST',
                    'quantity' => 1,
                    'status' => 'RETURNED',
                    'assigned_date' => '2024-01-18',
                    'returned_date' => '2024-12-05',
                    'note' => 'Bút đo pH/EC phục vụ 2 vụ sản xuất năm 2024',
                    'created_by' => $storekeeperId,
                    'last_calibration_date' => '2024-06-15',
                    'next_calibration_date' => '2025-06-15',
                    'calibration_status' => 'CALIBRATED',
                    'created_at' => '2024-01-18 09:00:00',
                    'updated_at' => '2024-12-05 16:00:00',
                ]);
            }

            // =========================================================
            // 4. HISTORICAL HARVESTS, LOTS & SEASON SETTLEMENTS (2023, 2024, 2025 COMPLETED)
            // =========================================================
            $ensureHarvestWithLot = function (array $h) use ($coopId) {
                $existing = DB::table('harvests')
                    ->where('crop_season_id', $h['crop_season_id'])
                    ->where('weighing_slip_code', $h['weighing_slip_code'])
                    ->first();
                if ($existing) {
                    return $existing->id;
                }
                $hid = (string) Str::uuid();
                DB::table('harvests')->insert([
                    'id' => $hid,
                    'crop_season_id' => $h['crop_season_id'],
                    'plot_id' => $h['plot_id'],
                    'harvest_date' => $h['harvest_date'],
                    'quantity' => $h['grade_a'] + $h['grade_b'],
                    'unit' => 'kg',
                    'grade' => 'GRADE_A',
                    'brix_level' => 8.8,
                    'uniformity_rate' => 95.0,
                    'stage_number' => 1,
                    'kcs_status' => 'PASSED',
                    'kcs_gate_check' => json_encode(['passed' => true, 'phi_checked' => true, 'note' => 'Đạt chuẩn OCOP & VietGAP']),
                    'weighing_slip_code' => $h['weighing_slip_code'],
                    'rejection_weight_kg' => $h['reject'],
                    'is_over_quota' => false,
                    'quota_excess_kg' => 0,
                    'quota_audit_status' => 'NORMAL',
                    'quality_information' => json_encode([
                        'grade_a_kg' => $h['grade_a'],
                        'grade_b_kg' => $h['grade_b'],
                        'reject_kg' => $h['reject'],
                        'is_settled' => true,
                        'settled_at' => $h['settled_at'].'T16:00:00Z',
                    ]),
                    'created_at' => $h['harvest_date'].' 10:00:00',
                    'updated_at' => $h['settled_at'].' 16:00:00',
                ]);

                if (!empty($h['lot_code']) && !DB::table('lots')->where('lot_code', $h['lot_code'])->exists()) {
                    DB::table('lots')->insert([
                        'id' => (string) Str::uuid(),
                        'lot_code' => $h['lot_code'],
                        'harvest_id' => $hid,
                        'quantity' => $h['grade_a'],
                        'unit' => 'kg',
                        'status' => 'SOLD',
                        'transformation_type' => 'DIRECT',
                        'source_information' => json_encode([
                            'crop' => 'Ớt Chuông Sweet Palermo OCOP',
                            'cooperative_id' => $coopId,
                            'packaging_date' => $h['harvest_date'],
                        ]),
                        'created_at' => $h['harvest_date'].' 14:00:00',
                        'updated_at' => $h['harvest_date'].' 14:00:00',
                    ]);
                }

                return $hid;
            };

            $ensureHarvestWithLot([
                'crop_season_id' => $season2023Id,
                'plot_id' => $a1->plot_id,
                'harvest_date' => '2023-07-15',
                'settled_at' => '2023-08-05',
                'grade_a' => 5800,
                'grade_b' => 800,
                'reject' => 120,
                'weighing_slip_code' => 'PC-SK-2023-01',
                'lot_code' => 'LOT-TT-2023-001',
            ]);
            $ensureHarvestWithLot([
                'crop_season_id' => $season2023Id,
                'plot_id' => $a2->plot_id,
                'harvest_date' => '2023-08-20',
                'settled_at' => '2023-09-10',
                'grade_a' => 3100,
                'grade_b' => 450,
                'reject' => 80,
                'weighing_slip_code' => 'PC-SK-2023-02',
                'lot_code' => 'LOT-TT-2023-002',
            ]);
            $ensureHarvestWithLot([
                'crop_season_id' => $season2024DxId,
                'plot_id' => $a1->plot_id,
                'harvest_date' => '2024-04-25',
                'settled_at' => '2024-05-15',
                'grade_a' => 6400,
                'grade_b' => 900,
                'reject' => 140,
                'weighing_slip_code' => 'PC-SK-2024-DX1',
                'lot_code' => 'LOT-TT-2024-001',
            ]);
            $ensureHarvestWithLot([
                'crop_season_id' => $season2024HtId,
                'plot_id' => $a2->plot_id,
                'harvest_date' => '2024-10-18',
                'settled_at' => '2024-11-12',
                'grade_a' => 5900,
                'grade_b' => 750,
                'reject' => 95,
                'weighing_slip_code' => 'PC-SK-2024-HT1',
                'lot_code' => 'LOT-TT-2024-002',
            ]);
            // Attach harvests to existing 2025 completed seasons too!
            $ensureHarvestWithLot([
                'crop_season_id' => $season2025HtId,
                'plot_id' => $a1->plot_id,
                'harvest_date' => '2025-05-10',
                'settled_at' => '2025-05-25',
                'grade_a' => 5400,
                'grade_b' => 650,
                'reject' => 110,
                'weighing_slip_code' => 'PC-SK-2025-HT1',
                'lot_code' => 'LOT-TT-2025-HT1',
            ]);
            $ensureHarvestWithLot([
                'crop_season_id' => $season2025TdId,
                'plot_id' => $a2->plot_id,
                'harvest_date' => '2025-09-18',
                'settled_at' => '2025-09-30',
                'grade_a' => 6200,
                'grade_b' => 700,
                'reject' => 90,
                'weighing_slip_code' => 'PC-SK-2025-TD1',
                'lot_code' => 'LOT-TT-2025-TD1',
            ]);

            // =========================================================
            // 5. RECEIVABLES & PAYABLES + HARVEST OFFSETS + FULL 2023-2025 CASHBOOK + JOURNAL
            // =========================================================
            $ensureDebt = function (array $d) use ($coopId) {
                $existing = DB::table('receivable_payables')
                    ->where('cooperative_id', $coopId)
                    ->where('debt_code', $d['debt_code'])
                    ->first();
                if ($existing) {
                    return $existing->id;
                }
                $did = (string) Str::uuid();
                DB::table('receivable_payables')->insert([
                    'id' => $did,
                    'cooperative_id' => $coopId,
                    'debt_code' => $d['debt_code'],
                    'debt_type' => $d['debt_type'],
                    'counterparty_type' => $d['counterparty_type'],
                    'counterparty_id' => $d['counterparty_id'] ?? null,
                    'counterparty_name' => $d['counterparty_name'],
                    'member_id' => $d['member_id'] ?? null,
                    'crop_season_id' => $d['crop_season_id'] ?? null,
                    'original_amount' => $d['original_amount'],
                    'outstanding_amount' => $d['outstanding_amount'],
                    'due_date' => $d['due_date'],
                    'status' => $d['status'],
                    'description' => $d['description'],
                    'created_at' => $d['created_at'],
                    'updated_at' => $d['updated_at'] ?? $d['created_at'],
                ]);

                return $did;
            };

            // 5.1 Year 2023 Cashflows (+1,200M capital + 620M sales = +1,820M inflow; -65M NCC -42M ops -195.46M QT1 -109.44M QT2 -140M Surplus = -551.90M outflow => +1,268.10M carryover!)
            $ensureCashAndJournal([
                'voucher_number' => 'PT-2023-VON01',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'BANK_112',
                'counterparty_scope' => 'INTERNAL_MEMBER',
                'member_id' => $a1->member_id,
                'amount' => 1200000000,
                'transaction_date' => '2023-01-05',
                'category' => 'GOP_VON_DIEU_LE',
                'payer_payee' => 'Sáng lập viên HTX Tân Tiến',
                'description' => 'Thu góp vốn điều lệ thành lập & mở rộng quy mô HTX năm 2023',
            ], [
                ['account_code' => '1121', 'debit_amount' => 1200000000, 'credit_amount' => 0],
                ['account_code' => '4111', 'debit_amount' => 0, 'credit_amount' => 1200000000],
            ], '2023-FY');

            $ensureCashAndJournal([
                'voucher_number' => 'PT-2023-CASH01',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'CASH_111',
                'counterparty_scope' => 'INTERNAL_MEMBER',
                'member_id' => $a2->member_id,
                'amount' => 250000000,
                'transaction_date' => '2023-01-12',
                'category' => 'GOP_VON_DIEU_LE',
                'payer_payee' => 'Hội đồng Xã viên HTX',
                'description' => 'Thu tiền mặt góp vốn lưu động quỹ tiền mặt đầu năm 2023',
            ], [
                ['account_code' => '1111', 'debit_amount' => 250000000, 'credit_amount' => 0],
                ['account_code' => '4111', 'debit_amount' => 0, 'credit_amount' => 250000000],
            ], '2023-FY');

            // Pay off 2023 supplier payable
            $debtNcc2023Id = $ensureDebt([
                'debt_code' => 'CN-NCC-2023-001',
                'debt_type' => 'PAYABLE',
                'counterparty_type' => 'SUPPLIER',
                'counterparty_name' => 'Công ty TNHH Phân Bón Sinh Học Bio-Grow',
                'original_amount' => 65000000,
                'outstanding_amount' => 0,
                'due_date' => '2023-03-15',
                'status' => 'SETTLED',
                'description' => 'Phải trả lô nhập kho PNK-2023-001 (Đã thanh toán đủ)',
                'created_at' => '2023-01-15 10:00:00',
                'updated_at' => '2023-03-10 15:00:00',
            ]);
            $txPayNcc2023 = $ensureCashAndJournal([
                'voucher_number' => 'PC-2023-NCC01',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'BANK_112',
                'amount' => 65000000,
                'transaction_date' => '2023-03-10',
                'category' => 'NHAP_VAT_TU',
                'payer_payee' => 'Công ty TNHH Phân Bón Sinh Học Bio-Grow',
                'description' => 'Thanh toán chuyển khoản công nợ nhập kho PNK-2023-001',
            ], [
                ['account_code' => '331', 'debit_amount' => 65000000, 'credit_amount' => 0],
                ['account_code' => '1121', 'debit_amount' => 0, 'credit_amount' => 65000000],
            ], '2023-FY');
            if (!DB::table('debt_settlements')->where('debt_id', $debtNcc2023Id)->exists()) {
                DB::table('debt_settlements')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'debt_id' => $debtNcc2023Id,
                    'settlement_type' => 'CASH_PAYMENT',
                    'payment_method' => 'BANK_TRANSFER',
                    'amount' => 65000000,
                    'settlement_date' => '2023-03-10',
                    'cash_transaction_id' => $txPayNcc2023,
                    'note' => 'Tất toán công nợ NCC Bio-Grow qua chuyển khoản',
                    'status' => 'POSTED',
                    'created_by' => $accountantId,
                    'created_at' => '2023-03-10 15:00:00',
                ]);
            }

            // 2023 operational expense & sales revenue
            $ensureCashAndJournal([
                'voucher_number' => 'PC-2023-QL01',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'CASH_111',
                'amount' => 42000000,
                'transaction_date' => '2023-05-20',
                'category' => 'CHI_PHI_QUAN_LY',
                'payer_payee' => 'Chi phí vận hành nhà màng & kiểm định VietGAP',
                'description' => 'Chi tiền mặt kiểm định đất, nước & bao bì sơ chế năm 2023',
            ], [
                ['account_code' => '642', 'debit_amount' => 42000000, 'credit_amount' => 0],
                ['account_code' => '1111', 'debit_amount' => 0, 'credit_amount' => 42000000],
            ], '2023-FY');

            $ensureCashAndJournal([
                'voucher_number' => 'PT-2023-BH01',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'BANK_112',
                'amount' => 620000000,
                'transaction_date' => '2023-09-18',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Hệ thống Siêu thị Co.opmart & Aeon Mall',
                'description' => 'Thu tiền bán nông sản Ớt Chuông Palermo Vụ Khởi Nghiệp 2023',
            ], [
                ['account_code' => '1121', 'debit_amount' => 620000000, 'credit_amount' => 0],
                ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 620000000],
            ], '2023-FY');

            // 2023 Reversed voucher pair demonstration
            $rev2023OrigId = $ensureCashAndJournal([
                'voucher_number' => 'PT-2023-REV0',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'CASH_111',
                'amount' => 15000000,
                'transaction_date' => '2023-06-10',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Thương lái địa phương (Hủy nhầm phiếu)',
                'description' => 'Phiếu thu ghi trùng số tiền — Đã lập bút toán đảo',
                'status' => 'REVERSED',
            ], [], '2023-FY');
            $ensureCashAndJournal([
                'voucher_number' => 'REV-PT-2023-REV0',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'CASH_111',
                'amount' => 15000000,
                'transaction_date' => '2023-06-10',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Bút toán đảo PT-2023-REV0',
                'description' => 'Bút toán đảo điều chỉnh phiếu PT-2023-REV0',
                'status' => 'POSTED',
                'reversal_of_id' => $rev2023OrigId,
            ], [], '2023-FY');

            // 2023 Member Debts + Season Settlements (2 members settled)
            $debt2023a1 = $ensureDebt([
                'debt_code' => 'CN-VT-2023-001',
                'debt_type' => 'RECEIVABLE',
                'counterparty_type' => 'MEMBER',
                'counterparty_id' => $a1->member_id,
                'counterparty_name' => $a1Name,
                'member_id' => $a1->member_id,
                'crop_season_id' => $season2023Id,
                'original_amount' => 22540000,
                'outstanding_amount' => 0,
                'due_date' => '2023-09-30',
                'status' => 'SETTLED',
                'description' => 'Nợ vật tư PXK-2023-001 vụ 2023 (Đã cấn trừ khi quyết toán)',
                'created_at' => '2023-02-05 10:00:00',
                'updated_at' => '2023-08-05 16:00:00',
            ]);
            $batch2023a1 = '11111111-2023-4000-8000-000000000001';
            $qt2023a1Tx = $ensureCashAndJournal([
                'voucher_number' => 'PC-QT-2023-001',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'BANK_112',
                'counterparty_scope' => 'INTERNAL_MEMBER',
                'member_id' => $a1->member_id,
                'amount' => 195460000,
                'transaction_date' => '2023-08-05',
                'category' => 'QUYET_TOAN_MUA_VU',
                'payer_payee' => $a1Name,
                'description' => 'Quyết toán sản lượng Vụ 2023 (5.800kg A, 800kg B) sau cấn trừ nợ 22.540.000đ',
                'source_type' => 'HARVEST_SETTLEMENT',
                'evidence_reference' => [
                    'settlement_batch_id' => $batch2023a1,
                    'crop_season_id' => $season2023Id,
                    'season_name' => 'Vụ Ớt chuông Palermo Khởi Nghiệp 2023 (Đã Quyết Toán)',
                    'gross_produce_value' => 223000000,
                    'service_fee_rate' => 0.025,
                    'service_fee' => 5000000,
                    'debt_offset' => 22540000,
                    'net_payout' => 195460000,
                    'fund_channel' => 'BANK_112',
                ],
            ], [
                ['account_code' => '331', 'debit_amount' => 218000000, 'credit_amount' => 0],
                ['account_code' => '131', 'debit_amount' => 0, 'credit_amount' => 22540000],
                ['account_code' => '1121', 'debit_amount' => 0, 'credit_amount' => 195460000],
            ], '2023-FY');
            if (!DB::table('debt_settlements')->where('debt_id', $debt2023a1)->exists()) {
                DB::table('debt_settlements')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'debt_id' => $debt2023a1,
                    'settlement_type' => 'HARVEST_OFFSET',
                    'payment_method' => 'HARVEST_OFFSET',
                    'amount' => 22540000,
                    'settlement_date' => '2023-08-05',
                    'cash_transaction_id' => $qt2023a1Tx,
                    'settlement_batch_id' => $batch2023a1,
                    'note' => 'Cấn trừ nợ vật tư PXK-2023-001 khi quyết toán Vụ 2023',
                    'status' => 'POSTED',
                    'created_by' => $accountantId,
                    'created_at' => '2023-08-05 16:00:00',
                ]);
            }

            // =========================================================
            // 5.2 YEAR 2024 CASHFLOWS, DEBTS & SETTLEMENTS (Q1..Q4 2024)
            // =========================================================
            $debtNcc2024a = $ensureDebt([
                'debt_code' => 'CN-NCC-2024-001',
                'debt_type' => 'PAYABLE',
                'counterparty_type' => 'SUPPLIER',
                'counterparty_name' => 'Công ty Vật tư Nông nghiệp Lâm Đồng Xanh',
                'original_amount' => 78500000,
                'outstanding_amount' => 0,
                'due_date' => '2024-03-30',
                'status' => 'SETTLED',
                'description' => 'Phải trả nhập kho PNK-2024-001 (Đã tất toán)',
                'created_at' => '2024-01-10 10:00:00',
                'updated_at' => '2024-03-25 14:00:00',
            ]);
            $txPayNcc2024 = $ensureCashAndJournal([
                'voucher_number' => 'PC-2024-NCC01',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'BANK_112',
                'amount' => 78500000,
                'transaction_date' => '2024-03-25',
                'category' => 'NHAP_VAT_TU',
                'payer_payee' => 'Công ty Vật tư Nông nghiệp Lâm Đồng Xanh',
                'description' => 'Chi chuyển khoản thanh toán hết công nợ PNK-2024-001',
            ], [
                ['account_code' => '331', 'debit_amount' => 78500000, 'credit_amount' => 0],
                ['account_code' => '1121', 'debit_amount' => 0, 'credit_amount' => 78500000],
            ], '2024-Q1');
            if (!DB::table('debt_settlements')->where('debt_id', $debtNcc2024a)->exists()) {
                DB::table('debt_settlements')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'debt_id' => $debtNcc2024a,
                    'settlement_type' => 'CASH_PAYMENT',
                    'payment_method' => 'BANK_TRANSFER',
                    'amount' => 78500000,
                    'settlement_date' => '2024-03-25',
                    'cash_transaction_id' => $txPayNcc2024,
                    'note' => 'Tất toán công nợ NCC Lâm Đồng Xanh',
                    'status' => 'POSTED',
                    'created_by' => $accountantId,
                    'created_at' => '2024-03-25 14:00:00',
                ]);
            }

            $ensureCashAndJournal([
                'voucher_number' => 'PC-2024-VT02',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'BANK_112',
                'amount' => 44000000,
                'transaction_date' => '2024-06-05',
                'category' => 'NHAP_VAT_TU',
                'payer_payee' => 'Công ty TNHH BVTV Sinh học Bảo Vệ Mùa Màng',
                'description' => 'Thanh toán chuyển khoản ngay lô nhập kho PNK-2024-002',
            ], [
                ['account_code' => '152', 'debit_amount' => 44000000, 'credit_amount' => 0],
                ['account_code' => '1121', 'debit_amount' => 0, 'credit_amount' => 44000000],
            ], '2024-Q2');

            // Sales across 2024 Q2 & Q4
            $ensureCashAndJournal([
                'voucher_number' => 'PT-2024-BH01',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'BANK_112',
                'amount' => 490000000,
                'transaction_date' => '2024-05-20',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Công ty Xuất khẩu Nông sản Đà Lạt GAP',
                'description' => 'Thu tiền xuất khẩu Ớt Sweet Palermo Vụ Đông Xuân 2024',
            ], [
                ['account_code' => '1121', 'debit_amount' => 490000000, 'credit_amount' => 0],
                ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 490000000],
            ], '2024-Q2');

            $ensureCashAndJournal([
                'voucher_number' => 'PT-2024-BH02',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'CASH_111',
                'amount' => 165000000,
                'transaction_date' => '2024-08-28',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Chuỗi Cửa hàng Thực phẩm Sạch Miền Nam',
                'description' => 'Thu tiền mặt bán nông sản sơ chế Quý 3/2024',
            ], [
                ['account_code' => '1111', 'debit_amount' => 165000000, 'credit_amount' => 0],
                ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 165000000],
            ], '2024-Q3');

            $ensureCashAndJournal([
                'voucher_number' => 'PT-2024-BH03',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'BANK_112',
                'amount' => 540000000,
                'transaction_date' => '2024-11-22',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Hệ thống Siêu thị WinMart & Lotte',
                'description' => 'Thu tiền bao tiêu nông sản Vụ Hè Thu 2024',
            ], [
                ['account_code' => '1121', 'debit_amount' => 540000000, 'credit_amount' => 0],
                ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 540000000],
            ], '2024-Q4');

            // 2024 Debts & Harvest Settlements (including 100%-offset CT-QT-2024-003)
            $debt2024Dx = $ensureDebt([
                'debt_code' => 'CN-VT-2024-001',
                'debt_type' => 'RECEIVABLE',
                'counterparty_type' => 'MEMBER',
                'counterparty_id' => $a1->member_id,
                'counterparty_name' => $a1Name,
                'member_id' => $a1->member_id,
                'crop_season_id' => $season2024DxId,
                'original_amount' => 25200000,
                'outstanding_amount' => 0,
                'due_date' => '2024-05-30',
                'status' => 'SETTLED',
                'description' => 'Nợ vật tư PXK-2024-001 Vụ Đông Xuân 2024 (Đã cấn trừ hết)',
                'created_at' => '2024-01-20 10:00:00',
                'updated_at' => '2024-05-15 16:00:00',
            ]);
            $batch2024a1 = '22222222-2024-4000-8000-000000000001';
            $qt2024DxTx = $ensureCashAndJournal([
                'voucher_number' => 'PC-QT-2024-001',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'BANK_112',
                'counterparty_scope' => 'INTERNAL_MEMBER',
                'member_id' => $a1->member_id,
                'amount' => 214637500,
                'transaction_date' => '2024-05-15',
                'category' => 'QUYET_TOAN_MUA_VU',
                'payer_payee' => $a1Name,
                'description' => 'Quyết toán Vụ Đông Xuân 2024 (6.400kg A, 900kg B) sau cấn trừ 25.200.000đ',
                'source_type' => 'HARVEST_SETTLEMENT',
                'evidence_reference' => [
                    'settlement_batch_id' => $batch2024a1,
                    'crop_season_id' => $season2024DxId,
                    'season_name' => 'Vụ Đông Xuân 2024 (Ớt chuông Palermo - Đã Quyết Toán)',
                    'gross_produce_value' => 246500000,
                    'service_fee_rate' => 0.025,
                    'service_fee' => 6162500,
                    'debt_offset' => 25200000,
                    'net_payout' => 214637500,
                    'fund_channel' => 'BANK_112',
                ],
            ], [
                ['account_code' => '331', 'debit_amount' => 239837500, 'credit_amount' => 0],
                ['account_code' => '131', 'debit_amount' => 0, 'credit_amount' => 25200000],
                ['account_code' => '1121', 'debit_amount' => 0, 'credit_amount' => 214637500],
            ], '2024-Q2');
            if (!DB::table('debt_settlements')->where('debt_id', $debt2024Dx)->exists()) {
                DB::table('debt_settlements')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'debt_id' => $debt2024Dx,
                    'settlement_type' => 'HARVEST_OFFSET',
                    'payment_method' => 'HARVEST_OFFSET',
                    'amount' => 25200000,
                    'settlement_date' => '2024-05-15',
                    'cash_transaction_id' => $qt2024DxTx,
                    'settlement_batch_id' => $batch2024a1,
                    'note' => 'Cấn trừ nợ vật tư Vụ Đông Xuân 2024',
                    'status' => 'POSTED',
                    'created_by' => $accountantId,
                    'created_at' => '2024-05-15 16:00:00',
                ]);
            }

            // Vụ Hè Thu 2024 settlement via CASH_111
            $debt2024Ht = $ensureDebt([
                'debt_code' => 'CN-VT-2024-002',
                'debt_type' => 'RECEIVABLE',
                'counterparty_type' => 'MEMBER',
                'counterparty_id' => $a2->member_id,
                'counterparty_name' => $a2Name,
                'member_id' => $a2->member_id,
                'crop_season_id' => $season2024HtId,
                'original_amount' => 19800000,
                'outstanding_amount' => 0,
                'due_date' => '2024-11-30',
                'status' => 'SETTLED',
                'description' => 'Nợ vật tư PXK-2024-002 Vụ Hè Thu 2024 (Đã cấn trừ khi quyết toán)',
                'created_at' => '2024-06-22 10:00:00',
                'updated_at' => '2024-11-12 15:00:00',
            ]);
            $batch2024Ht = '22222222-2024-4000-8000-000000000002';
            $qt2024HtTx = $ensureCashAndJournal([
                'voucher_number' => 'PC-QT-2024-002',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'CASH_111',
                'counterparty_scope' => 'INTERNAL_MEMBER',
                'member_id' => $a2->member_id,
                'amount' => 199868750,
                'transaction_date' => '2024-11-12',
                'category' => 'QUYET_TOAN_MUA_VU',
                'payer_payee' => $a2Name,
                'description' => 'Quyết toán tiền mặt Vụ Hè Thu 2024 sau cấn trừ 19.800.000đ',
                'source_type' => 'HARVEST_SETTLEMENT',
                'evidence_reference' => [
                    'settlement_batch_id' => $batch2024Ht,
                    'crop_season_id' => $season2024HtId,
                    'season_name' => 'Vụ Hè Thu 2024 (Ớt chuông Palermo Vàng - Đã Quyết Toán)',
                    'gross_produce_value' => 225250000,
                    'service_fee_rate' => 0.025,
                    'service_fee' => 5631250,
                    'debt_offset' => 19800000,
                    'net_payout' => 199868750,
                    'fund_channel' => 'CASH_111',
                ],
            ], [
                ['account_code' => '331', 'debit_amount' => 219668750, 'credit_amount' => 0],
                ['account_code' => '131', 'debit_amount' => 0, 'credit_amount' => 19800000],
                ['account_code' => '1111', 'debit_amount' => 0, 'credit_amount' => 199868750],
            ], '2024-Q4');
            if (!DB::table('debt_settlements')->where('debt_id', $debt2024Ht)->exists()) {
                DB::table('debt_settlements')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'debt_id' => $debt2024Ht,
                    'settlement_type' => 'HARVEST_OFFSET',
                    'payment_method' => 'HARVEST_OFFSET',
                    'amount' => 19800000,
                    'settlement_date' => '2024-11-12',
                    'cash_transaction_id' => $qt2024HtTx,
                    'settlement_batch_id' => $batch2024Ht,
                    'note' => 'Cấn trừ nợ vật tư Vụ Hè Thu 2024',
                    'status' => 'POSTED',
                    'created_by' => $accountantId,
                    'created_at' => '2024-11-12 15:00:00',
                ]);
            }

            // =========================================================
            // 5.3 YEAR 2025 Q1–Q3 CASHFLOWS, EXISTING 2025 SETTLEMENTS & OPEN PAYABLE FOR TESTING
            // =========================================================
            $ensureCashAndJournal([
                'voucher_number' => 'PT-2025-Q1-BH',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'BANK_112',
                'amount' => 380000000,
                'transaction_date' => '2025-03-18',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Siêu thị BigC & Bách Hóa Xanh',
                'description' => 'Thu bán nông sản chế biến OCOP Quý 1/2025',
            ], [
                ['account_code' => '1121', 'debit_amount' => 380000000, 'credit_amount' => 0],
                ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 380000000],
            ], '2025-Q1');

            $ensureCashAndJournal([
                'voucher_number' => 'PT-2025-Q2-TM',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'CASH_111',
                'amount' => 180000000,
                'transaction_date' => '2025-05-18',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Cửa hàng Nông sản OCOP Đà Lạt & TP.HCM',
                'description' => 'Thu tiền mặt bán ớt chuông Palermo đợt 1 Vụ Hè Thu 2025',
            ], [
                ['account_code' => '1111', 'debit_amount' => 180000000, 'credit_amount' => 0],
                ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 180000000],
            ], '2025-Q2');

            $ensureCashAndJournal([
                'voucher_number' => 'PC-2025-Q1-QL',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'CASH_111',
                'amount' => 36000000,
                'transaction_date' => '2025-03-28',
                'category' => 'CHI_PHI_QUAN_LY',
                'payer_payee' => 'Chi trả công nhân sơ chế đóng gói Q1/2025',
                'description' => 'Chi tiền mặt nhân công sơ chế và vận hành kho lạnh Quý 1/2025',
            ], [
                ['account_code' => '642', 'debit_amount' => 36000000, 'credit_amount' => 0],
                ['account_code' => '1111', 'debit_amount' => 0, 'credit_amount' => 36000000],
            ], '2025-Q1');

            $ensureCashAndJournal([
                'voucher_number' => 'PT-2025-Q2-BH',
                'transaction_type' => 'INCOME',
                'fund_channel' => 'BANK_112',
                'amount' => 425000000,
                'transaction_date' => '2025-06-12',
                'category' => 'BAN_HANG_NONG_SAN',
                'payer_payee' => 'Công ty Nông Sản Sạch Sài Gòn',
                'description' => 'Thu tiền bao tiêu Ớt chuông Vụ Hè Thu 2025',
            ], [
                ['account_code' => '1121', 'debit_amount' => 425000000, 'credit_amount' => 0],
                ['account_code' => '511', 'debit_amount' => 0, 'credit_amount' => 425000000],
            ], '2025-Q2');

            // Open supplier PAYABLE (from PNK-2025-Q1-01, partially settled) + Open Member PAYABLE_336 so user can test "Trả nợ NCC" button!
            $debtNcc2025 = $ensureDebt([
                'debt_code' => 'CN-NCC-2025-OPEN',
                'debt_type' => 'PAYABLE',
                'counterparty_type' => 'SUPPLIER',
                'counterparty_name' => 'Công ty TNHH Phân Bón Haifa Việt Nam',
                'original_amount' => 38500000,
                'outstanding_amount' => 18500000,
                'due_date' => '2025-07-30',
                'status' => 'PARTIALLY_SETTLED',
                'description' => 'Phải trả NCC Haifa lô PNK-2025-Q1-01 (Đã trả 20tr, còn 18.5tr chờ trả)',
                'created_at' => '2025-01-20 10:00:00',
                'updated_at' => '2025-04-15 10:00:00',
            ]);
            $txPart2025 = $ensureCashAndJournal([
                'voucher_number' => 'PC-2025-NCC01',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'BANK_112',
                'amount' => 20000000,
                'transaction_date' => '2025-04-15',
                'category' => 'NHAP_VAT_TU',
                'payer_payee' => 'Công ty TNHH Phân Bón Haifa Việt Nam',
                'description' => 'Thanh toán đợt 1 công nợ NCC Haifa PNK-2025-Q1-01',
            ], [
                ['account_code' => '331', 'debit_amount' => 20000000, 'credit_amount' => 0],
                ['account_code' => '1121', 'debit_amount' => 0, 'credit_amount' => 20000000],
            ], '2025-Q2');
            if (!DB::table('debt_settlements')->where('debt_id', $debtNcc2025)->exists()) {
                DB::table('debt_settlements')->insert([
                    'id' => (string) Str::uuid(),
                    'cooperative_id' => $coopId,
                    'debt_id' => $debtNcc2025,
                    'settlement_type' => 'CASH_PAYMENT',
                    'payment_method' => 'BANK_TRANSFER',
                    'amount' => 20000000,
                    'settlement_date' => '2025-04-15',
                    'cash_transaction_id' => $txPart2025,
                    'note' => 'Trả trước 20.000.000đ cho NCC Haifa',
                    'status' => 'POSTED',
                    'created_by' => $accountantId,
                    'created_at' => '2025-04-15 10:00:00',
                ]);
            }

            // Settlements for existing 2025 seasons (Hè Thu 2025 & Thu Đông 2025)
            $ensureCashAndJournal([
                'voucher_number' => 'PC-QT-2025-HT1',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'BANK_112',
                'counterparty_scope' => 'INTERNAL_MEMBER',
                'member_id' => $a1->member_id,
                'amount' => 175250000,
                'transaction_date' => '2025-05-25',
                'category' => 'QUYET_TOAN_MUA_VU',
                'payer_payee' => $a1Name,
                'description' => 'Quyết toán Vụ Hè Thu 2025 Đạ Sar (5.400kg A, 650kg B)',
                'source_type' => 'HARVEST_SETTLEMENT',
                'evidence_reference' => [
                    'settlement_batch_id' => '33333333-2025-4000-8000-000000000001',
                    'crop_season_id' => $season2025HtId,
                    'season_name' => 'Vụ Hè Thu 2025 (Ớt chuông Sweet Palermo Vàng Đạ Sar)',
                    'gross_produce_value' => 205250000,
                    'service_fee_rate' => 0.025,
                    'service_fee' => 5131250,
                    'debt_offset' => 24868750,
                    'net_payout' => 175250000,
                    'fund_channel' => 'BANK_112',
                ],
            ], [
                ['account_code' => '331', 'debit_amount' => 200118750, 'credit_amount' => 0],
                ['account_code' => '131', 'debit_amount' => 0, 'credit_amount' => 24868750],
                ['account_code' => '1121', 'debit_amount' => 0, 'credit_amount' => 175250000],
            ], '2025-Q2');

            $ensureCashAndJournal([
                'voucher_number' => 'PC-QT-2025-TD1',
                'transaction_type' => 'EXPENSE',
                'fund_channel' => 'CASH_111',
                'counterparty_scope' => 'INTERNAL_MEMBER',
                'member_id' => $a2->member_id,
                'amount' => 208500000,
                'transaction_date' => '2025-09-30',
                'category' => 'QUYET_TOAN_MUA_VU',
                'payer_payee' => $a2Name,
                'description' => 'Quyết toán Vụ Thu Đông 2025 Đỏ (6.200kg A, 700kg B)',
                'source_type' => 'HARVEST_SETTLEMENT',
                'evidence_reference' => [
                    'settlement_batch_id' => '33333333-2025-4000-8000-000000000002',
                    'crop_season_id' => $season2025TdId,
                    'season_name' => 'Vụ Thu Đông 2025 (Ớt chuông Sweet Palermo Đỏ - Đã Quyết Toán)',
                    'gross_produce_value' => 234500000,
                    'service_fee_rate' => 0.025,
                    'service_fee' => 5862500,
                    'debt_offset' => 20137500,
                    'net_payout' => 208500000,
                    'fund_channel' => 'CASH_111',
                ],
            ], [
                ['account_code' => '331', 'debit_amount' => 228637500, 'credit_amount' => 0],
                ['account_code' => '131', 'debit_amount' => 0, 'credit_amount' => 20137500],
                ['account_code' => '1111', 'debit_amount' => 0, 'credit_amount' => 208500000],
            ], '2025-Q3');

            // =========================================================
            // 6. HISTORICAL GENERAL MEETINGS & EXECUTED SURPLUS DISTRIBUTION PLANS (2023 & 2024)
            // =========================================================
            foreach ([
                ['date' => '2024-02-20', 'title' => 'Đại hội Thành viên Tổng kết Năm Tài chính 2023', 'desc' => 'Thông qua BCTC năm 2023 và Nghị quyết phân phối thặng dư niên độ 2023 theo Luật HTX 2012/2023.'],
                ['date' => '2023-01-18', 'title' => 'Đại hội Thành viên Triển khai Kế hoạch Sản xuất 2023', 'desc' => 'Phê duyệt quy chế tín dụng vật tư nội bộ và mức phí dịch vụ HTX 2.5%.'],
            ] as $m) {
                if (!DB::table('meetings')->where('cooperative_id', $coopId)->where('title', $m['title'])->exists()) {
                    DB::table('meetings')->insert([
                        'id' => (string) Str::uuid(),
                        'cooperative_id' => $coopId,
                        'meeting_type' => 'ANNUAL_GENERAL',
                        'meeting_date' => $m['date'],
                        'title' => $m['title'],
                        'description' => $m['desc'],
                        'status' => 'COMPLETED',
                        'created_at' => $m['date'].' 08:00:00',
                        'updated_at' => $m['date'].' 17:00:00',
                    ]);
                }
            }

            $ensureSurplusPlan = function (array $sp) use ($coopId, $accountantId, $ownerId, $members, $ensureCashAndJournal) {
                $existing = DB::table('surplus_distribution_plans')
                    ->where('cooperative_id', $coopId)
                    ->where('financial_year', $sp['year'])
                    ->first();
                if ($existing) {
                    return;
                }
                $spId = (string) Str::uuid();
                $distributable = $sp['distributable'];
                DB::table('surplus_distribution_plans')->insert([
                    'id' => $spId,
                    'cooperative_id' => $coopId,
                    'plan_code' => $sp['plan_code'],
                    'fiscal_period' => 'FY'.$sp['year'],
                    'financial_year' => $sp['year'],
                    'source_result_reference' => json_encode([
                        'total_revenue' => $sp['revenue'],
                        'resolution_number' => $sp['res_no'],
                        'resolution_date' => $sp['payout_date'],
                    ]),
                    'rule_version_reference' => 'LUAT-HTX-2023-DIEU-64',
                    'total_surplus' => $sp['total_surplus'],
                    'distributable_surplus' => $distributable,
                    'capital_weight' => 40,
                    'service_usage_weight' => 60,
                    'total_amount' => $distributable,
                    'internal_service_surplus' => $sp['internal_surplus'],
                    'external_service_surplus' => $sp['external_surplus'],
                    'unallocated_common_fund_amount' => $sp['total_surplus'] - $distributable,
                    'patronage_distribution_rate' => 60,
                    'reserve_fund_rate' => 10,
                    'status' => 'EXECUTED',
                    'approval_status' => 'APPROVED',
                    'created_by' => $accountantId,
                    'approved_by' => $ownerId,
                    'created_at' => $sp['payout_date'].' 09:00:00',
                    'updated_at' => $sp['payout_date'].' 16:00:00',
                ]);

                $countM = $members->count();
                $perCap = round(($distributable * 0.4) / $countM, 2);
                $perServ = round(($distributable * 0.6) / $countM, 2);
                foreach ($members as $idx => $m) {
                    $mInfo = json_decode((string) $m->identity_information, true) ?: [];
                    $capSnap = (float) ($mInfo['contributed_capital'] ?? 50000000);
                    $allocTotal = round($perCap + $perServ, 2);
                    DB::table('surplus_distribution_allocations')->insert([
                        'id' => (string) Str::uuid(),
                        'plan_id' => $spId,
                        'member_id' => $m->id,
                        'capital_contribution_snapshot' => $capSnap,
                        'service_usage_snapshot' => 5000 + ($idx * 800),
                        'capital_share_amount' => $perCap,
                        'service_share_amount' => $perServ,
                        'total_allocated_amount' => $allocTotal,
                        'basis_value' => $allocTotal,
                        'allocation_amount' => $allocTotal,
                        'debt_deduction' => 0,
                        'net_payout_amount' => $allocTotal,
                        'reinvest_as_capital' => false,
                        'rule_reference' => json_encode(['service_weight' => 60, 'capital_weight' => 40, 'law' => 'LUAT-HTX-2023-DIEU-64']),
                        'created_at' => $sp['payout_date'].' 16:00:00',
                    ]);
                }

                $ensureCashAndJournal([
                    'voucher_number' => $sp['voucher_number'],
                    'transaction_type' => 'EXPENSE',
                    'fund_channel' => 'BANK_112',
                    'amount' => $distributable,
                    'transaction_date' => $sp['payout_date'],
                    'category' => 'PHAN_PHOI_THANG_DU',
                    'counterparty_scope' => 'INTERNAL_MEMBER',
                    'payer_payee' => "Chi trả thặng dư xã viên niên độ {$sp['year']}",
                    'description' => "Thực thi chi trả phân phối thặng dư & cổ tức niên độ {$sp['year']} theo Nghị quyết {$sp['res_no']}",
                    'source_type' => 'SURPLUS_DISTRIBUTION',
                ], [
                    ['account_code' => '421', 'debit_amount' => $distributable, 'credit_amount' => 0],
                    ['account_code' => '1121', 'debit_amount' => 0, 'credit_amount' => $distributable],
                ], $sp['period_key']);
            };

            $ensureSurplusPlan([
                'year' => 2023,
                'plan_code' => 'KH-PPTD-2023-01',
                'revenue' => 4200000000,
                'total_surplus' => 320000000,
                'internal_surplus' => 240000000,
                'external_surplus' => 80000000,
                'distributable' => 140000000,
                'res_no' => 'NQ-DHDCD-2024-01',
                'payout_date' => '2024-02-25',
                'voucher_number' => 'PC-LN-2023-01',
                'period_key' => '2024-Q1',
            ]);

            $ensureSurplusPlan([
                'year' => 2024,
                'plan_code' => 'KH-PPTD-2024-01',
                'revenue' => 6150000000,
                'total_surplus' => 640000000,
                'internal_surplus' => 450000000,
                'external_surplus' => 190000000,
                'distributable' => 260000000,
                'res_no' => 'NQ-DHDCD-2025-01',
                'payout_date' => '2025-03-28',
                'voucher_number' => 'PC-LN-2024-01',
                'period_key' => '2025-Q1',
            ]);
        });
    }
}
