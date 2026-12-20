<?php

namespace Database\Seeders;

use Database\Seeders\Support\OcopDemoEvidencePdfBuilder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\Ocop\Dossier\Application\Services\OcopReadinessService;
use Modules\Ocop\Evidence\Application\Services\OcopEvidenceAutoExtractionService;

/**
 * Hydrates the Shared Cooperative Evidence Vault and ALL demo OCOP dossiers
 * (OCOP-2026-DALAT-001..004 & OCOP-2026-DONDUONG-005) with:
 *  1. 100% complete 14/14 checklist coverage (MC_01..MC_14 per docs/42 & QĐ 148/1489)
 *  2. Real auto-extracted evidences (frozen JSONB extracted_snapshot + Dompdf PDF from live DB)
 *  3. Publication-grade multi-page Vietnamese PDFs for all non-auto-extractable legal/lab/story evidences
 *  4. Full MinIO + local fallback synchronization & SHA-256 verification
 */
class OcopCompleteDemoEvidencesSeeder extends Seeder
{
    public function run(): void
    {
        $now = now();
        $coop = DB::table('cooperatives')->where('cooperative_code', 'HTX-TANTIEN-01')->first();
        if (!$coop) {
            return;
        }
        $coopId = $coop->id;
        $legal = json_decode((string) ($coop->legal_information ?? '{}'), true) ?: [];
        $contact = json_decode((string) ($coop->contact_information ?? '{}'), true) ?: [];

        $adminUserId = DB::table('users')->where('username', 'admin_htx')->value('id')
            ?? DB::table('users')->where('username', 'admin')->value('id')
            ?? DB::table('users')->where('cooperative_id', $coopId)->value('id');

        // Ensure PRD-PALERMO-TRIO has GTIN & PUC for clean MC_06 extraction
        DB::table('products')
            ->where('cooperative_id', $coopId)
            ->where('product_code', 'PRD-PALERMO-TRIO')
            ->update([
                'puc_code' => 'VN-LDO-PUC-001',
                'gtin_barcode' => '8938531234042',
                'standard_applied' => 'VietGAP TCVN 11892-1:2017',
                'updated_at' => $now,
            ]);

        // Load real cooperative operational statistics directly from DB (zero hardcoding)
        $unitRows = DB::table('production_units')
            ->where('cooperative_id', $coopId)
            ->orderBy('unit_code')
            ->get();
        $unitIds = $unitRows->pluck('id')->all();
        $plotRows = DB::table('farm_plots')
            ->whereIn('production_unit_id', $unitIds)
            ->get();
        $memberCount = (int) DB::table('members')
            ->where('cooperative_id', $coopId)
            ->where('status', 'ACTIVE')
            ->count();

        $productionUnitsSummary = [];
        foreach ($unitRows as $u) {
            $uPlots = $plotRows->where('production_unit_id', $u->id);
            $productionUnitsSummary[] = [
                'unit_code' => $u->unit_code,
                'name' => $u->name,
                'plots' => $uPlots->count(),
                'area_ha' => (float) $uPlots->sum('area'),
            ];
        }

        $baseCtx = [
            'coop_id' => $coopId,
            'coop_code' => $coop->cooperative_code,
            'coop_name' => $coop->legal_name,
            'coop_short_name' => $coop->display_name ?? $coop->legal_name,
            'tax_code' => $legal['tax_code'] ?? '5801458921',
            'registration_number' => $legal['registration_number'] ?? '4201089234',
            'charter_capital' => (float) ($legal['charter_capital'] ?? 2500000000),
            'representative_name' => $legal['representative_name'] ?? 'Mai Văn Tân',
            'representative_title' => $legal['representative_title'] ?? 'Chủ tịch HĐQT kiêm Giám đốc',
            'business_sectors' => $legal['business_sectors'] ?? [
                'Trồng trọt rau, củ, quả công nghệ cao',
                'Dịch vụ cung ứng vật tư nông nghiệp & phân bón sinh học',
                'Sơ chế, đóng gói & bao tiêu nông sản OCOP xuất khẩu',
            ],
            'address' => $contact['address'] ?? 'Số 12 Hòn Bồ, Phường 12, Thành phố Đà Lạt, Tỉnh Lâm Đồng',
            'phone' => $contact['phone_number'] ?? '02633829988',
            'email' => $contact['email'] ?? 'info@htxtantien.vn',
            'website' => $contact['website'] ?? 'https://htxtantien.vn',
            'member_count' => $memberCount,
            'unit_count' => $unitRows->count(),
            'plot_count' => $plotRows->count(),
            'total_area_ha' => (float) $plotRows->sum('area'),
            'production_units' => $productionUnitsSummary,
        ];

        // 1. Seed / Refresh Shared Cooperative Vault Master Documents (application_id = NULL)
        $vaultMasterDefs = [
            'MC_01_BUSINESS_REG' => [
                'doc_type' => 'MC_01_BUSINESS_REG',
                'title' => 'Giấy chứng nhận đăng ký Hợp tác xã số 4201089234 (MST 5801458921)',
                'evidence_type' => 'LEGAL_DOCUMENT',
                'semantic_tag' => 'BUSINESS_REGISTRATION',
                'legal_reference' => 'Luật HTX 17/2023/QH15 & Nghị định 92/2024/NĐ-CP',
                'file_name' => 'MC01_GCN_Dang_Ky_HTX_Tan_Tien_4201089234.pdf',
                'file_reference' => 'evidences/vault/htx-tantien/MC01_GCN_Dang_Ky_HTX_Tan_Tien_4201089234.pdf',
                'valid_from' => '2025-04-15',
                'valid_to' => null,
                'indicator_codes' => ['TC-A.2.1'],
                'metadata' => [
                    'document_number' => '4201089234',
                    'issuing_agency' => 'Phòng Tài chính - Kế hoạch TP. Đà Lạt',
                    'tax_code' => $baseCtx['tax_code'],
                ],
                'note' => 'Giấy CN ĐK HTX thay đổi lần 3 theo Luật HTX 17/2023/QH15, xác nhận vốn điều lệ 2,5 tỷ đồng và tư cách pháp nhân chủ thể OCOP.',
            ],
            'MC_02_PRODUCTION_ELIGIBILITY' => [
                'doc_type' => 'MC_02_PRODUCTION_ELIGIBILITY',
                'title' => 'Giấy chứng nhận cơ sở đủ điều kiện An toàn thực phẩm số ATTP-LDO-2025-0148',
                'evidence_type' => 'CERTIFICATE',
                'semantic_tag' => 'FOOD_SAFETY_CERTIFICATE',
                'legal_reference' => 'Nghị định 15/2018/NĐ-CP & Thông tư 38/2018/TT-BNNPTNT',
                'file_name' => 'MC02_GCN_Du_Dieu_Kien_ATTP_LDO_2025_0148.pdf',
                'file_reference' => 'evidences/vault/htx-tantien/MC02_GCN_Du_Dieu_Kien_ATTP_LDO_2025_0148.pdf',
                'valid_from' => '2025-03-01',
                'valid_to' => '2028-03-01',
                'indicator_codes' => ['TC-C.2.1'],
                'metadata' => [
                    'document_number' => 'ATTP-LDO-2025-0148',
                    'issuing_agency' => 'Chi cục QLCL Nông lâm sản & Thủy sản — Sở NN&MT Lâm Đồng',
                    'grade' => 'Xếp loại A',
                ],
                'note' => 'Chứng nhận nhà sơ chế 850 m² & kho mát 8-10°C đạt chuẩn ATTP xếp loại A, hiệu lực đến 01/03/2028.',
            ],
            'MC_07_IP_PROTECTION' => [
                'doc_type' => 'MC_07_IP_PROTECTION',
                'title' => 'Quyết định 42819/QĐ-SHTT bảo hộ nhãn hiệu "Sweet Palermo Tân Tiến" & GCN nhãn hiệu chứng nhận Đà Lạt',
                'evidence_type' => 'CERTIFICATE',
                'semantic_tag' => 'IP_TRADEMARK_CERTIFICATE',
                'legal_reference' => 'Luật Sở hữu trí tuệ 07/2022/QH15',
                'file_name' => 'MC07_42819_QD_SHTT_Bao_Ho_Nhan_Hieu_Va_CN_Da_Lat.pdf',
                'file_reference' => 'evidences/vault/htx-tantien/MC07_42819_QD_SHTT_Bao_Ho_Nhan_Hieu_Va_CN_Da_Lat.pdf',
                'valid_from' => '2025-08-18',
                'valid_to' => '2035-08-18',
                'indicator_codes' => ['TC-C.3.1'],
                'metadata' => [
                    'document_number' => '42819/QĐ-SHTT',
                    'cert_number' => '4-0512894',
                    'issuing_agency' => 'Cục Sở hữu trí tuệ (Bộ KH&CN) & Sở KH&CN Lâm Đồng',
                ],
                'note' => 'Quyết định chấp nhận đơn hợp lệ nhãn hiệu tập thể nhóm 31/35 và quyền sử dụng nhãn hiệu chứng nhận "Đà Lạt – Kết tinh kỳ diệu từ đất lành" số 118/GCN-ĐL.',
            ],
            'MC_08_ENVIRONMENT' => [
                'doc_type' => 'MC_08_ENVIRONMENT',
                'title' => 'Hồ sơ Đăng ký Bảo vệ Môi trường số 09/ĐKMT-P12 & Biên bản thu gom vỏ bao gói BVTV 4 quý',
                'evidence_type' => 'LEGAL_DOCUMENT',
                'semantic_tag' => 'ENVIRONMENTAL_COMMITMENT',
                'legal_reference' => 'Luật BVMT 72/2020/QH14, NĐ 08/2022/NĐ-CP & TTLT 05/2016',
                'file_name' => 'MC08_09_DKMT_P12_Bao_Ve_Moi_Truong_Va_Thu_Gom_BVTV.pdf',
                'file_reference' => 'evidences/vault/htx-tantien/MC08_09_DKMT_P12_Bao_Ve_Moi_Truong_Va_Thu_Gom_BVTV.pdf',
                'valid_from' => '2025-05-20',
                'valid_to' => null,
                'indicator_codes' => ['TC-A.4.1'],
                'metadata' => [
                    'document_number' => '09/ĐKMT-P12',
                    'issuing_agency' => 'UBND Phường 12 TP. Đà Lạt & Cty CP Dịch vụ Đô thị Đà Lạt',
                    'hazardous_waste_code' => '19 08 01',
                ],
                'note' => '12 bể chứa vỏ bao gói BVTV chuẩn TTLT 05/2016, bàn giao 133,9 kg CTNH năm 2025 và ủ compost tuần hoàn phụ phẩm.',
            ],
            'MC_09_QUALITY_SYSTEM' => [
                'doc_type' => 'MC_09_QUALITY_SYSTEM',
                'title' => 'Giấy chứng nhận VietGAP Trồng trọt số VietGAP-TT-2025-0988/VNC (Vinacert cấp cho 65,0 ha)',
                'evidence_type' => 'CERTIFICATE',
                'semantic_tag' => 'VIETGAP_CERTIFICATE',
                'legal_reference' => 'TCVN 11892-1:2017 (Thực hành nông nghiệp tốt — Trồng trọt)',
                'file_name' => 'MC09_VietGAP_TT_2025_0988_Vinacert_Hieu_Luc_2028.pdf',
                'file_reference' => 'evidences/vault/htx-tantien/MC09_VietGAP_TT_2025_0988_Vinacert_Hieu_Luc_2028.pdf',
                'valid_from' => '2025-02-18',
                'valid_to' => '2028-02-17',
                'indicator_codes' => ['TC-C.2.1'],
                'metadata' => [
                    'document_number' => 'VietGAP-TT-2025-0988/VNC',
                    'issuing_agency' => 'Tổng công ty CP Chứng nhận và Giám định Vinacert',
                    'standard' => 'TCVN 11892-1:2017',
                ],
                'note' => 'Chứng nhận VietGAP trồng trọt toàn HTX trên 65,0 ha / 15 thửa đất / 06 vùng sản xuất tập trung, hiệu lực đến 17/02/2028.',
            ],
            'MC_14_AWARDS' => [
                'doc_type' => 'MC_14_AWARDS',
                'title' => 'Bằng khen UBND Tỉnh Lâm Đồng số 2188/QĐ-UBND & Chứng nhận Sản phẩm Nông nghiệp Tiêu biểu 2025',
                'evidence_type' => 'CERTIFICATE',
                'semantic_tag' => 'AWARD_RECOGNITION',
                'legal_reference' => 'Quyết định 2188/QĐ-UBND tỉnh Lâm Đồng & QĐ 148/QĐ-TTg',
                'file_name' => 'MC14_2188_QD_UBND_Bang_Khen_Va_San_Pham_Tieu_Bieu_2025.pdf',
                'file_reference' => 'evidences/vault/htx-tantien/MC14_2188_QD_UBND_Bang_Khen_Va_San_Pham_Tieu_Bieu_2025.pdf',
                'valid_from' => '2025-12-12',
                'valid_to' => null,
                'indicator_codes' => ['TC-B.2.1'],
                'metadata' => [
                    'document_number' => '2188/QĐ-UBND',
                    'issuing_agency' => 'UBND Tỉnh Lâm Đồng & Liên minh HTX Việt Nam',
                ],
                'note' => 'Bằng khen HTX CNC tiêu biểu, Chứng nhận Sản phẩm Nông nghiệp tiêu biểu tỉnh Lâm Đồng 2025 và CoopStar Awards 2024.',
            ],
        ];

        // Clean old shared vault records for this cooperative to make seeding 100% idempotent
        $oldVaultIds = DB::table('evidences')
            ->where('cooperative_id', $coopId)
            ->whereNull('application_id')
            ->pluck('id')
            ->all();
        if (!empty($oldVaultIds)) {
            DB::table('evidences')->whereIn('source_evidence_id', $oldVaultIds)->update(['source_evidence_id' => null]);
            DB::table('evidence_links')->whereIn('evidence_id', $oldVaultIds)->delete();
            DB::table('evidence_versions')->whereIn('evidence_id', $oldVaultIds)->delete();
            DB::table('evidences')->whereIn('id', $oldVaultIds)->delete();
        }

        $vaultMasters = [];
        foreach ($vaultMasterDefs as $mcCode => $def) {
            $pdfCtx = array_merge($baseCtx, [
                'title' => $def['title'],
                'document_number' => $def['metadata']['document_number'] ?? $mcCode,
                'cert_number' => $def['metadata']['cert_number'] ?? null,
                'legal_basis' => $def['legal_reference'],
            ]);
            $pdfBytes = OcopDemoEvidencePdfBuilder::renderPdf($def['doc_type'], $pdfCtx);
            OcopDemoEvidencePdfBuilder::storePdfBytes($def['file_reference'], $pdfBytes);
            $checksum = hash('sha256', $pdfBytes);
            $fileSize = strlen($pdfBytes);

            $vaultEvId = (string) Str::uuid();
            $vaultVerId = (string) Str::uuid();

            DB::table('evidences')->insert([
                'id' => $vaultEvId,
                'cooperative_id' => $coopId,
                'application_id' => null,
                'source_evidence_id' => null,
                'title' => $def['title'],
                'evidence_type' => $def['evidence_type'],
                'semantic_tag' => $def['semantic_tag'],
                'legal_reference' => $def['legal_reference'],
                'metadata' => json_encode($def['metadata'], JSON_UNESCAPED_UNICODE),
                'source_type' => 'UPLOAD',
                'status' => 'VERIFIED',
                'current_version_id' => null,
                'verified_by' => $adminUserId,
                'verified_at' => '2026-01-10 09:00:00',
                'valid_from' => $def['valid_from'],
                'valid_to' => $def['valid_to'],
                'uploaded_by' => $adminUserId,
                'created_at' => $now,
                'updated_at' => $now,
            ]);

            DB::table('evidence_versions')->insert([
                'id' => $vaultVerId,
                'evidence_id' => $vaultEvId,
                'version_number' => 1,
                'file_reference' => $def['file_reference'],
                'file_name' => $def['file_name'],
                'checksum' => $checksum,
                'mime_type' => 'application/pdf',
                'file_size' => $fileSize,
                'status' => 'ACTIVE',
                'uploaded_by' => $adminUserId,
                'uploaded_at' => '2026-01-08 08:30:00',
                'replacement_reason' => null,
            ]);

            DB::table('evidences')->where('id', $vaultEvId)->update(['current_version_id' => $vaultVerId]);

            $vaultMasters[$mcCode] = array_merge($def, [
                'vault_evidence_id' => $vaultEvId,
                'checksum' => $checksum,
                'file_size' => $fileSize,
            ]);
        }

        // 2. Per-dossier Product-specific profiles (tailored authentic content for all 5 dossiers)
        $dossierProfiles = $this->dossierProfiles();

        /** @var OcopEvidenceAutoExtractionService $extractor */
        $extractor = app(OcopEvidenceAutoExtractionService::class);

        $applications = DB::table('ocop_applications')
            ->where('cooperative_id', $coopId)
            ->orderBy('application_number')
            ->get();

        foreach ($applications as $appRow) {
            $appNum = $appRow->application_number;
            $profile = $dossierProfiles[$appNum] ?? $this->fallbackProfileForApp($appNum);
            $product = DB::table('products')->where('id', $appRow->product_id)->first();
            $prodSpec = json_decode((string) ($product->specification ?? '{}'), true) ?: [];

            // Resolve indicator IDs belonging to this dossier's criteria_version
            $indicators = $this->resolveIndicatorsMap((string) $appRow->criteria_version_id);

            // Ensure complete 11/11 self_assessments (preserve existing completed scores, fill missing)
            $this->ensureCompleteSelfAssessments($appRow->id, $indicators, $profile['scores'], $now);

            // Clean old evidences on this dossier so we rebuild cleanly without duplicates/stubs
            $oldEvIds = DB::table('evidences')->where('application_id', $appRow->id)->pluck('id')->all();
            if (!empty($oldEvIds)) {
                DB::table('evidence_links')->whereIn('evidence_id', $oldEvIds)->delete();
                DB::table('evidence_versions')->whereIn('evidence_id', $oldEvIds)->delete();
                DB::table('evidences')->whereIn('id', $oldEvIds)->delete();
            }

            // Temporarily set editable status so OcopEvidenceAutoExtractionService runs legitimately
            $originalStatus = $appRow->status;
            $statusTemporarilyChanged = !in_array($originalStatus, ['DRAFT', 'SELF_ASSESSING', 'SELF_EVALUATING', 'READY_FOR_SUBMISSION', 'NEED_REVISION'], true);
            if ($statusTemporarilyChanged) {
                DB::table('ocop_applications')->where('id', $appRow->id)->update(['status' => 'SELF_EVALUATING']);
            }

            $checklistLinked = [];

            // 2A. Run REAL Auto-Extraction for all 6 internal HTX data streams
            $extractTypes = [
                'FARM_PLOT' => ['mc' => 'MC_03_RAW_MATERIAL', 'tag' => 'FARM_PLOT_OR_LAND_USE', 'legal' => 'Nghị định 98/2018/NĐ-CP & TCCS 774:2020/BVTV'],
                'MEMBER_LIST' => ['mc' => null, 'tag' => 'LOCAL_LABOR_ROSTER', 'legal' => 'Luật Hợp tác xã 17/2023/QH15'],
                'MEMBER_CHAIN' => ['mc' => 'MC_03_RAW_MATERIAL', 'tag' => 'SUPPLY_CONTRACT', 'legal' => 'Nghị định 98/2018/NĐ-CP về liên kết chuỗi nông sản'],
                'PHI_JOURNAL' => ['mc' => 'MC_13_INTERNAL_CONTROL', 'tag' => 'PHI_LOG', 'legal' => 'TCVN 12850:2019 & TCVN 11892-1:2017 (VietGAP)'],
                'MC_10_ACCOUNTING' => ['mc' => 'MC_10_ACCOUNTING', 'tag' => 'ACCOUNTING_REPORT', 'legal' => 'Thông tư 71/2024/TT-BTC (Chế độ kế toán HTX)'],
                'MC_06_BARCODE_QR' => ['mc' => 'MC_06_BARCODE_QR', 'tag' => 'PACKAGING_AND_QR_LABEL', 'legal' => 'TCVN 12850:2019, TT 17/2021/TT-BNNPTNT & NĐ 43/2017'],
            ];

            $scopeUnitId = null;
            if (!empty($profile['unit_code'])) {
                $scopeUnitId = DB::table('production_units')
                    ->where('cooperative_id', $coopId)
                    ->where('unit_code', $profile['unit_code'])
                    ->value('id');
            }

            try {
                foreach ($extractTypes as $exType => $metaInfo) {
                    $extracted = $extractor->extractInternalEvidence(
                        applicationId: $appRow->id,
                        extractionType: $exType,
                        requestedBy: $adminUserId,
                        productionUnitId: in_array($exType, ['FARM_PLOT', 'PHI_JOURNAL'], true) ? $scopeUnitId : null,
                        scopeInput: ['date_to' => '2026-12-20']
                    );

                    // Mirror extracted PDF to BOTH local and configured evidence disk
                    $ver = $extracted->currentVersion;
                    if ($ver && $ver->file_reference) {
                        $this->mirrorFileAcrossDisks($ver->file_reference);
                    }

                    // Mark verified and enrich metadata/legal_reference/semantic_tag
                    DB::table('evidences')->where('id', $extracted->id)->update([
                        'semantic_tag' => $metaInfo['tag'],
                        'legal_reference' => $metaInfo['legal'],
                        'status' => 'VERIFIED',
                        'verified_by' => $adminUserId,
                        'verified_at' => '2026-01-12 11:00:00',
                        'metadata' => json_encode([
                            'extraction_type' => $exType,
                            'auto_extracted_from_db' => true,
                            'application_number' => $appNum,
                        ], JSON_UNESCAPED_UNICODE),
                        'updated_at' => $now,
                    ]);

                    if ($metaInfo['mc'] && !isset($checklistLinked[$metaInfo['mc']])) {
                        $checklistLinked[$metaInfo['mc']] = $extracted->id;
                    }
                }
            } finally {
                if ($statusTemporarilyChanged) {
                    DB::table('ocop_applications')->where('id', $appRow->id)->update(['status' => $originalStatus]);
                }
            }

            // 2B. Attach all 6 Shared Vault Master Documents (preserving source_evidence_id for reuse tracking!)
            foreach ($vaultMasters as $mcCode => $vm) {
                $copyEvId = (string) Str::uuid();
                $copyVerId = (string) Str::uuid();

                DB::table('evidences')->insert([
                    'id' => $copyEvId,
                    'cooperative_id' => $coopId,
                    'application_id' => $appRow->id,
                    'source_evidence_id' => $vm['vault_evidence_id'],
                    'title' => $vm['title'],
                    'evidence_type' => $vm['evidence_type'],
                    'semantic_tag' => $vm['semantic_tag'],
                    'legal_reference' => $vm['legal_reference'],
                    'metadata' => json_encode($vm['metadata'], JSON_UNESCAPED_UNICODE),
                    'source_type' => 'VAULT_ATTACH',
                    'status' => 'VERIFIED',
                    'current_version_id' => null,
                    'verified_by' => $adminUserId,
                    'verified_at' => '2026-01-12 14:00:00',
                    'valid_from' => $vm['valid_from'],
                    'valid_to' => $vm['valid_to'],
                    'uploaded_by' => $adminUserId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                DB::table('evidence_versions')->insert([
                    'id' => $copyVerId,
                    'evidence_id' => $copyEvId,
                    'version_number' => 1,
                    'file_reference' => $vm['file_reference'],
                    'file_name' => $vm['file_name'],
                    'checksum' => $vm['checksum'],
                    'mime_type' => 'application/pdf',
                    'file_size' => $vm['file_size'],
                    'status' => 'ACTIVE',
                    'uploaded_by' => $adminUserId,
                    'uploaded_at' => '2026-01-12 10:00:00',
                    'replacement_reason' => null,
                ]);

                DB::table('evidences')->where('id', $copyEvId)->update(['current_version_id' => $copyVerId]);

                foreach ($vm['indicator_codes'] as $indCode) {
                    if (isset($indicators[$indCode])) {
                        DB::table('evidence_links')->insert([
                            'evidence_id' => $copyEvId,
                            'indicator_id' => $indicators[$indCode],
                            'relevance' => 'HIGH',
                            'note' => $vm['note'],
                            'created_by' => $adminUserId,
                            'created_at' => $now,
                        ]);
                    }
                }

                $checklistLinked[$mcCode] = $copyEvId;
            }

            // 2C. Create 5 Product-Specific External Evidences with full multi-page authentic PDFs
            $productCtx = array_merge($baseCtx, [
                'product_code' => $product->product_code ?? 'PRD-OCOP',
                'product_name' => $product->product_name ?? 'Sản phẩm OCOP HTX Tân Tiến',
                'packaging' => $prodSpec['packaging'] ?? 'Khay sinh học 500g',
                'weight' => $prodSpec['weight'] ?? '100g - 150g/trái',
                'gtin' => $product->gtin_barcode ?? '',
                'puc_code' => $product->puc_code ?? '',
            ]);

            $slug = Str::slug($appNum);
            $isDraftDossier = $originalStatus === 'DRAFT';

            $productEvidences = [
                [
                    'mc' => 'MC_04_QUALITY_DECLARATION',
                    'doc_type' => 'MC_04_QUALITY_DECLARATION',
                    'title' => "Bản Tự công bố chất lượng số {$profile['self_decl_no']} & Tiêu chuẩn cơ sở {$profile['tccs_no']} — {$productCtx['product_name']}",
                    'evidence_type' => 'LEGAL_DOCUMENT',
                    'semantic_tag' => 'QUALITY_DECLARATION',
                    'legal_reference' => 'Mẫu số 01 Phụ lục I Nghị định 15/2018/NĐ-CP & TCCS',
                    'file_name' => "MC04_Tu_Cong_Bo_TCCS_{$slug}.pdf",
                    'file_reference' => "evidences/{$slug}/MC04_Tu_Cong_Bo_TCCS_{$slug}.pdf",
                    'valid_from' => '2026-01-10',
                    'valid_to' => null,
                    'status' => 'VERIFIED',
                    'indicator_codes' => ['TC-C.1.1'],
                    'ctx' => [
                        'document_number' => $profile['self_decl_no'],
                        'tccs_number' => $profile['tccs_no'],
                        'brix_spec' => $profile['brix_spec'],
                        'color_desc' => $profile['color_desc'],
                        'lab_ref' => $profile['quatest_no'],
                    ],
                    'metadata' => [
                        'document_number' => $profile['self_decl_no'],
                        'tccs_number' => $profile['tccs_no'],
                        'issuing_agency' => $baseCtx['coop_name'].' (Nộp Sở NN&MT Lâm Đồng)',
                    ],
                    'note' => "Bản Tự công bố sản phẩm {$productCtx['product_name']} kèm bảng chỉ tiêu TCCS đầy đủ theo NĐ 15/2018/NĐ-CP.",
                ],
                [
                    'mc' => 'MC_05_LAB_TEST',
                    'doc_type' => 'MC_05_QUATEST',
                    'title' => "Phiếu kết quả thử nghiệm QUATEST 3 số {$profile['quatest_no']} (Độ Brix {$profile['brix_actual']}°Bx, Vitamin C, Kim loại nặng & Vi sinh)",
                    'evidence_type' => 'LAB_REPORT',
                    'semantic_tag' => 'LAB_TEST_RESULT',
                    'legal_reference' => 'QCVN 8-2:2011/BYT, QCVN 8-3:2012/BYT & ISO/IEC 17025 (VILAS 004)',
                    'file_name' => "MC05_QUATEST3_{$slug}_ISO17025.pdf",
                    'file_reference' => "evidences/{$slug}/MC05_QUATEST3_{$slug}_ISO17025.pdf",
                    'valid_from' => '2026-04-15',
                    'valid_to' => '2027-04-15',
                    'status' => 'VERIFIED',
                    'indicator_codes' => ['TC-C.1.1'],
                    'ctx' => [
                        'document_number' => $profile['quatest_no'],
                        'sample_code' => $profile['quatest_sample'],
                        'brix_actual' => $profile['brix_actual'],
                        'vitamin_c' => $profile['vitamin_c'],
                        'beta_carotene' => $profile['beta_carotene'],
                        'test_date' => '08/04/2026',
                        'issue_date' => '15/04/2026',
                    ],
                    'metadata' => [
                        'document_number' => $profile['quatest_no'],
                        'lab_name' => 'Trung tâm Kỹ thuật TCĐLCL 3 (QUATEST 3 — VILAS 004)',
                        'brix_result' => $profile['brix_actual'].' °Bx',
                    ],
                    'note' => "Phiếu kiểm nghiệm ISO/IEC 17025 còn hạn ≤ 12 tháng: Độ ngọt {$profile['brix_actual']}°Bx, Vitamin C {$profile['vitamin_c']} mg/100g, Kim loại nặng & Vi sinh 100% ĐẠT.",
                ],
                [
                    'mc' => 'MC_05_LAB_TEST',
                    'doc_type' => 'MC_05_PASTEUR',
                    'title' => "Phiếu phân tích đa dư lượng 45 hoạt chất BVTV Viện Pasteur số {$profile['pasteur_no']} (100% KPH)",
                    'evidence_type' => 'LAB_REPORT',
                    'semantic_tag' => 'TEST_RESULT_CERTIFICATE',
                    'legal_reference' => 'Thông tư 50/2016/TT-BYT & ISO/IEC 17025 (VILAS 029)',
                    'file_name' => "MC05_Pasteur_45_Hoat_Chat_BVTV_{$slug}.pdf",
                    'file_reference' => "evidences/{$slug}/MC05_Pasteur_45_Hoat_Chat_BVTV_{$slug}.pdf",
                    'valid_from' => '2026-05-05',
                    'valid_to' => '2027-05-05',
                    'status' => 'VERIFIED',
                    'indicator_codes' => ['TC-C.2.2'],
                    'ctx' => [
                        'document_number' => $profile['pasteur_no'],
                        'sample_code' => $profile['pasteur_sample'],
                        'issue_date' => '05/05/2026',
                    ],
                    'metadata' => [
                        'document_number' => $profile['pasteur_no'],
                        'lab_name' => 'Viện Pasteur — Trung tâm Kiểm nghiệm ATTP (VILAS 029)',
                        'screened_ingredients' => '45 hoạt chất BVTV — 100% KPH',
                    ],
                    'note' => 'Kiểm định sắc ký khối phổ GC-MS/MS & LC-MS/MS 45 hoạt chất BVTV: 100% Không phát hiện (KPH), đối khớp hoàn toàn thời gian cách ly PHI.',
                ],
                [
                    'mc' => 'MC_11_MARKET_PROMOTION',
                    'doc_type' => 'MC_11_MARKET_PROMOTION',
                    'title' => "Hồ sơ Phát triển thị trường, Hợp đồng bao tiêu {$profile['contract_no']} & Hóa đơn điện tử — {$productCtx['product_name']}",
                    'evidence_type' => 'LEGAL_DOCUMENT',
                    'semantic_tag' => 'MARKET_DISTRIBUTION',
                    'legal_reference' => 'Nghị định 123/2020/NĐ-CP về hóa đơn điện tử & QĐ 148/QĐ-TTg',
                    'file_name' => "MC11_Hop_Dong_Bao_Tieu_Thi_Truong_{$slug}.pdf",
                    'file_reference' => "evidences/{$slug}/MC11_Hop_Dong_Bao_Tieu_Thi_Truong_{$slug}.pdf",
                    'valid_from' => '2025-01-01',
                    'valid_to' => '2027-12-31',
                    'status' => 'VERIFIED',
                    'indicator_codes' => ['TC-B.1.1', 'TC-A.3.1'],
                    'ctx' => [
                        'document_number' => $profile['contract_no'],
                        'partner_primary' => $profile['partner_primary'],
                        'partner_secondary' => $profile['partner_secondary'],
                        'monthly_commit' => $profile['monthly_commit'],
                        'floor_price' => $profile['floor_price'],
                        'channels' => $profile['channels'],
                    ],
                    'metadata' => [
                        'document_number' => $profile['contract_no'],
                        'partners' => "{$profile['partner_primary']}, {$profile['partner_secondary']}",
                    ],
                    'note' => "Hợp đồng bao tiêu 03 năm với {$profile['partner_primary']} & {$profile['partner_secondary']}, kèm bảng kê hóa đơn GTGT điện tử và gian hàng TMĐT PostMart.",
                ],
                [
                    'mc' => 'MC_12_PRODUCT_STORY',
                    'doc_type' => 'MC_12_PRODUCT_STORY',
                    'title' => "Ấn phẩm Câu chuyện sản phẩm \"{$profile['story_title']}\" (Song ngữ Việt – Anh)",
                    'evidence_type' => 'LEGAL_DOCUMENT',
                    'semantic_tag' => 'PRODUCT_STORY',
                    'legal_reference' => 'QĐ 148/QĐ-TTg & QĐ 1489/QĐ-TTg (Tiêu chí Phần B — Bản sắc địa phương)',
                    'file_name' => "MC12_Cau_Chuyen_San_Pham_{$slug}_Song_Ngu.pdf",
                    'file_reference' => "evidences/{$slug}/MC12_Cau_Chuyen_San_Pham_{$slug}_Song_Ngu.pdf",
                    'valid_from' => '2026-01-05',
                    'valid_to' => null,
                    'status' => $isDraftDossier ? 'ACTIVE' : 'VERIFIED',
                    'indicator_codes' => ['TC-B.2.1'],
                    'ctx' => [
                        'document_number' => $profile['story_no'],
                        'story_title' => $profile['story_title'],
                        'story_subtitle' => $profile['story_subtitle'],
                        'chapter_1' => $profile['chapter_1'],
                        'chapter_2' => $profile['chapter_2'],
                        'chapter_3' => $profile['chapter_3'],
                        'chapter_4' => $profile['chapter_4'],
                        'english_summary' => $profile['english_summary'],
                    ],
                    'metadata' => [
                        'document_number' => $profile['story_no'],
                        'languages' => 'Tiếng Việt & English',
                    ],
                    'note' => "Ấn phẩm câu chuyện sản phẩm 05 chương song ngữ Việt – Anh gắn liền thổ nhưỡng cao nguyên Lâm Viên & 24 xã viên {$baseCtx['coop_name']}.",
                ],
            ];

            foreach ($productEvidences as $pe) {
                $pdfCtx = array_merge($productCtx, $pe['ctx'], [
                    'title' => $pe['title'],
                    'legal_basis' => $pe['legal_reference'],
                ]);
                $pdfBytes = OcopDemoEvidencePdfBuilder::renderPdf($pe['doc_type'], $pdfCtx);
                OcopDemoEvidencePdfBuilder::storePdfBytes($pe['file_reference'], $pdfBytes);
                $checksum = hash('sha256', $pdfBytes);
                $fileSize = strlen($pdfBytes);

                $evId = (string) Str::uuid();
                $verId = (string) Str::uuid();

                DB::table('evidences')->insert([
                    'id' => $evId,
                    'cooperative_id' => $coopId,
                    'application_id' => $appRow->id,
                    'source_evidence_id' => null,
                    'title' => $pe['title'],
                    'evidence_type' => $pe['evidence_type'],
                    'semantic_tag' => $pe['semantic_tag'],
                    'legal_reference' => $pe['legal_reference'],
                    'metadata' => json_encode($pe['metadata'], JSON_UNESCAPED_UNICODE),
                    'source_type' => 'UPLOAD',
                    'status' => $pe['status'],
                    'current_version_id' => null,
                    'verified_by' => $pe['status'] === 'VERIFIED' ? $adminUserId : null,
                    'verified_at' => $pe['status'] === 'VERIFIED' ? '2026-01-12 14:30:00' : null,
                    'valid_from' => $pe['valid_from'],
                    'valid_to' => $pe['valid_to'],
                    'uploaded_by' => $adminUserId,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                DB::table('evidence_versions')->insert([
                    'id' => $verId,
                    'evidence_id' => $evId,
                    'version_number' => 1,
                    'file_reference' => $pe['file_reference'],
                    'file_name' => $pe['file_name'],
                    'checksum' => $checksum,
                    'mime_type' => 'application/pdf',
                    'file_size' => $fileSize,
                    'status' => 'ACTIVE',
                    'uploaded_by' => $adminUserId,
                    'uploaded_at' => '2026-01-12 10:30:00',
                    'replacement_reason' => null,
                ]);

                DB::table('evidences')->where('id', $evId)->update(['current_version_id' => $verId]);

                foreach ($pe['indicator_codes'] as $indCode) {
                    if (isset($indicators[$indCode])) {
                        DB::table('evidence_links')->insert([
                            'evidence_id' => $evId,
                            'indicator_id' => $indicators[$indCode],
                            'relevance' => 'HIGH',
                            'note' => $pe['note'],
                            'created_by' => $adminUserId,
                            'created_at' => $now,
                        ]);
                    }
                }

                if (!isset($checklistLinked[$pe['mc']])) {
                    $checklistLinked[$pe['mc']] = $evId;
                }
            }

            // 2D. Update checklist_state (all 14 slots explicitly linked), snapshots, & metadata on dossier
            $checklistState = OcopReadinessService::defaultChecklistState();
            foreach ($checklistState as $code => &$slot) {
                $slot['status'] = 'COMPLETED';
                $slot['linked_evidence_id'] = $checklistLinked[$code] ?? null;
                $slot['updated_at'] = $now->toIso8601String();
            }
            unset($slot);

            DB::table('ocop_applications')->where('id', $appRow->id)->update([
                'target_star' => $appRow->target_star ?: 4,
                'eval_year' => $appRow->eval_year ?: 2026,
                'eval_batch' => $appRow->eval_batch ?: 'Đợt 1 (2026)',
                'eval_level' => $appRow->eval_level ?: 'PROVINCE',
                'commune_confirmation_status' => $appRow->commune_confirmation_status ?: ($originalStatus === 'DRAFT' ? 'PENDING' : 'CONFIRMED'),
                'checklist_state' => json_encode($checklistState, JSON_UNESCAPED_UNICODE),
                'subject_snapshot' => json_encode([
                    'legal_name' => $coop->legal_name,
                    'tax_code' => $baseCtx['tax_code'],
                    'representative_name' => $baseCtx['representative_name'],
                    'address' => $baseCtx['address'],
                ], JSON_UNESCAPED_UNICODE),
                'product_snapshot' => json_encode([
                    'product_code' => $product->product_code ?? null,
                    'product_name' => $product->product_name ?? null,
                    'gtin_barcode' => $product->gtin_barcode ?? null,
                    'puc_code' => $product->puc_code ?? null,
                ], JSON_UNESCAPED_UNICODE),
                'updated_at' => $now,
            ]);
        }
    }

    private function mirrorFileAcrossDisks(string $storagePath): void
    {
        $configuredDisk = (string) config('filesystems.evidence_disk', 'local');
        if ($configuredDisk === '' || $configuredDisk === 'local') {
            return;
        }

        try {
            if (Storage::disk($configuredDisk)->exists($storagePath) && !Storage::disk('local')->exists($storagePath)) {
                Storage::disk('local')->put($storagePath, (string) Storage::disk($configuredDisk)->get($storagePath));
            } elseif (Storage::disk('local')->exists($storagePath) && !Storage::disk($configuredDisk)->exists($storagePath)) {
                Storage::disk($configuredDisk)->put($storagePath, (string) Storage::disk('local')->get($storagePath));
            }
        } catch (\Throwable) {
            // Safe fallback if remote MinIO is unreachable
        }
    }

    private function resolveIndicatorsMap(string $criteriaVersionId): array
    {
        $groupIds = DB::table('criteria_groups')
            ->where('criteria_version_id', $criteriaVersionId)
            ->pluck('id')
            ->all();

        if (empty($groupIds)) {
            return DB::table('indicators')->pluck('id', 'code')->toArray();
        }

        return DB::table('indicators')
            ->join('criteria', 'indicators.criterion_id', '=', 'criteria.id')
            ->whereIn('criteria.criteria_group_id', $groupIds)
            ->pluck('indicators.id', 'indicators.code')
            ->toArray();
    }

    private function ensureCompleteSelfAssessments(string $appId, array $indicators, array $defaultScores, mixed $now): void
    {
        $existingIndIds = DB::table('self_assessments')
            ->where('application_id', $appId)
            ->pluck('indicator_id')
            ->all();

        foreach ($defaultScores as $code => [$score, $explanation]) {
            $indId = $indicators[$code] ?? null;
            if (!$indId) {
                continue;
            }
            if (!in_array($indId, $existingIndIds, true)) {
                DB::table('self_assessments')->insert([
                    'id' => (string) Str::uuid(),
                    'application_id' => $appId,
                    'indicator_id' => $indId,
                    'score' => $score,
                    'explanation' => $explanation,
                    'status' => 'COMPLETED',
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }
        }
    }

    private function dossierProfiles(): array
    {
        return [
            'OCOP-2026-DALAT-001' => [
                'unit_code' => 'VT-DALAT-01',
                'self_decl_no' => '01/HTXTT-2026',
                'tccs_no' => 'TCCS 01:2025/HTXTT',
                'brix_spec' => '8,5',
                'brix_actual' => '9,4',
                'vitamin_c' => '142,0',
                'beta_carotene' => '1.620',
                'color_desc' => 'Đỏ ruby chín đều, dáng quả thuôn dài đặc trưng Sweet Palermo (18–22 cm)',
                'quatest_no' => 'KT3-04921/2026/TN',
                'quatest_sample' => 'M26-04921-PAL-RED',
                'pasteur_no' => 'PAST-LD-8821/2026',
                'pasteur_sample' => 'PT26-8821-RED',
                'contract_no' => '08/2025/HĐ-TT-COOP',
                'partner_primary' => 'Liên hiệp HTX Thương mại TP.HCM (Saigon Co.op)',
                'partner_secondary' => 'Công ty CP Dịch vụ Thương mại Tổng hợp WinCommerce (WinMart)',
                'monthly_commit' => '15 tấn/tháng (180 tấn/năm) — Giao hàng trực tiếp kho mát TP.HCM & Hà Nội',
                'floor_price' => 'Giá sàn bảo hiểm 68.000 VNĐ/kg (Grade A Brix ≥ 8,5°)',
                'channels' => [
                    ['channel' => 'Hệ thống Siêu thị', 'partner' => 'Co.opmart, Co.opXtra & WinMart (65 điểm bán)', 'coverage' => 'TP.HCM, Hà Nội, Đà Nẵng', 'volume' => '145 tấn/năm'],
                    ['channel' => 'Cửa hàng Nông sản sạch', 'partner' => 'Annam Gourmet, Finelife & Farmers Market', 'coverage' => 'TP.HCM & Đà Lạt', 'volume' => '28 tấn/năm'],
                    ['channel' => 'Sàn Thương mại điện tử', 'partner' => 'PostMart.vn OCOP, ShopeeFarm & Website HTX', 'coverage' => 'Toàn quốc (Ship lạnh)', 'volume' => '12 tấn/năm'],
                ],
                'story_no' => 'CCSP-01/2026/HTXTT',
                'story_title' => 'SWEET PALERMO ĐỎ TÂN TIẾN — GIỌT NGỌT TINH TÚY LANGBIANG',
                'story_subtitle' => 'Hành trình chắt lọc vị ngọt tự nhiên từ cao nguyên sương mù Đà Lạt',
                'chapter_1' => 'Nằm trên triền đồi Hòn Bồ (Phường 12, TP. Đà Lạt) ở độ cao 1.520m so với mực nước biển, vùng trồng VT-DALAT-01 của HTX Nông nghiệp Tân Tiến thụ hưởng biên độ nhiệt ngày – đêm chênh lệch từ 10°C đến 12°C. Chính khí hậu ôn đới đặc thù kết hợp nguồn nước suối đầu nguồn thanh khiết giúp trái ớt chuông Sweet Palermo Đỏ tích lũy lượng đường tự nhiên vượt trội lên tới 9,4°Brix, hoàn toàn không có vị hăng cay của các dòng ớt chuông thông thường.',
                'chapter_2' => 'Khởi nguồn từ năm 2018 với khát vọng đưa nông sản Đà Lạt thoát khỏi điệp khúc "được mùa mất giá", 24 xã viên nòng cốt của HTX đã liên kết đầu tư đồng bộ nhà màng công nghệ cao chuẩn Israel, chuyển giao kỹ thuật canh tác không đất trên giá thể xơ dừa đã qua xử lý và hệ thống tưới nhỏ giọt định lượng tự động theo cảm biến EC/pH.',
                'chapter_3' => 'Mỗi đợt chăm sóc tại HTX Tân Tiến đều được ghi nhận minh bạch vào Nhật ký Canh tác Điện tử (TCVN 12850:2019), kiểm soát nghiêm ngặt ngưỡng an toàn thời gian cách ly PHI tối thiểu 14 ngày trước thu hoạch. Kết quả thử nghiệm tại QUATEST 3 cho thấy hàm lượng Vitamin C đạt 142 mg/100g (cao gấp gần 3 lần cam tươi) và 45/45 hoạt chất thuốc BVTV đều Không phát hiện (KPH).',
                'chapter_4' => 'Chuỗi giá trị Sweet Palermo Đỏ đã tạo việc làm ổn định quanh năm cho hơn 40 lao động địa phương và đồng bào K\'Ho vùng đệm Langbiang với thu nhập bình quân tăng 1,8 lần so với canh tác truyền thống. 100% phế phụ phẩm thân lá được ủ compost vi sinh tuần hoàn và vỏ bao bì sử dụng khay sinh học thân thiện môi trường.',
                'english_summary' => 'Grown at 1,520 meters above sea level in Da Lat\'s mist-kissed highlands by Tan Tien Agricultural Cooperative, Sweet Palermo Red delivers an extraordinary 9.4° Brix natural sweetness and 142 mg/100g Vitamin C. Certified under VietGAP (TCVN 11892-1:2017) with full digital QR traceability from greenhouse to table, every crisp, ruby-red pepper reflects sustainable circular farming and empowers local highland farming families.',
                'scores' => [
                    'TC-A.1.1' => [10.0, '100% diện tích canh tác thuộc vùng trồng Đạ Sar & Phường 12 Đà Lạt của xã viên HTX.'],
                    'TC-A.2.1' => [5.0, '100% xã viên và nhân công thu hoạch là lao động thường trú địa phương.'],
                    'TC-A.3.1' => [10.0, 'Ký hợp đồng liên kết bao tiêu chuỗi giá trị dài hạn với Saigon Co.op & WinMart.'],
                    'TC-A.4.1' => [12.0, 'Đăng ký BVMT đầy đủ, thu gom 100% bao bì thuốc BVTV và ủ phân hữu cơ compost.'],
                    'TC-B.1.1' => [7.0, 'Phân phối rộng rãi tại hơn 65 siêu thị Co.opmart, WinMart và sàn TMĐT PostMart.'],
                    'TC-B.1.2' => [7.0, 'Bao bì in mã vạch GS1 8938531234011, tem QR truy xuất lô hàng TCVN 12850:2019.'],
                    'TC-B.2.1' => [7.0, 'Ấn phẩm câu chuyện sản phẩm song ngữ Việt – Anh chuyên nghiệp.'],
                    'TC-C.1.1' => [9.0, 'Độ ngọt Brix đạt 9,4°Bx, Vitamin C 142 mg/100g theo phiếu thử nghiệm QUATEST 3.'],
                    'TC-C.2.1' => [10.0, 'Chứng nhận VietGAP số VietGAP-TT-2025-0988/VNC hiệu lực đến 17/02/2028.'],
                    'TC-C.2.2' => [5.0, 'Tuân thủ 100% thời gian cách ly PHI và phiếu Pasteur 45 hoạt chất KPH.'],
                    'TC-C.3.1' => [4.5, 'Quyết định 42819/QĐ-SHTT và GCN nhãn hiệu chứng nhận Đà Lạt.'],
                ],
            ],
            'OCOP-2026-DALAT-002' => [
                'unit_code' => 'VT-DASAR-02',
                'self_decl_no' => '02/HTXTT-2026',
                'tccs_no' => 'TCCS 02:2025/HTXTT',
                'brix_spec' => '8,8',
                'brix_actual' => '9,6',
                'vitamin_c' => '156,0',
                'beta_carotene' => '1.180',
                'color_desc' => 'Vàng óng rực rỡ đồng nhất, thịt quả dày giòn ngọt thanh, ít hạt',
                'quatest_no' => 'KT3-04922/2026/TN',
                'quatest_sample' => 'M26-04922-PAL-YEL',
                'pasteur_no' => 'PAST-LD-8822/2026',
                'pasteur_sample' => 'PT26-8822-YEL',
                'contract_no' => '14/2025/HĐ-TT-BHX',
                'partner_primary' => 'Công ty CP Thương mại Bách Hóa Xanh',
                'partner_secondary' => 'Central Retail Việt Nam (Hệ thống Siêu thị GO! / Tops Market)',
                'monthly_commit' => '12 tấn/tháng (144 tấn/năm) — Bao tiêu toàn bộ sản lượng Grade A vùng Đạ Sar',
                'floor_price' => 'Giá sàn bảo hiểm 70.000 VNĐ/kg (Grade A Brix ≥ 8,8°)',
                'channels' => [
                    ['channel' => 'Hệ thống Siêu thị', 'partner' => 'Tops Market, GO! & Bách Hóa Xanh Fresh', 'coverage' => 'TP.HCM, Bình Dương, Đồng Nai', 'volume' => '112 tấn/năm'],
                    ['channel' => 'Chuỗi HORECA & Salad Bar', 'partner' => 'Hệ thống nhà hàng Âu & Khách sạn 5 sao Đà Lạt', 'coverage' => 'Lâm Đồng & TP.HCM', 'volume' => '24 tấn/năm'],
                    ['channel' => 'Sàn Thương mại điện tử', 'partner' => 'PostMart.vn & TikiNGON Fresh', 'coverage' => 'Nội thành TP.HCM & Hà Nội', 'volume' => '10 tấn/năm'],
                ],
                'story_no' => 'CCSP-02/2026/HTXTT',
                'story_title' => 'SWEET PALERMO VÀNG ĐẠ SAR — NẮNG CAO NGUYÊN TRONG TỪNG THỚ QUẢ',
                'story_subtitle' => 'Sắc vàng mật ngọt từ vùng chuyên canh nhà màng xã Đạ Sar, Lạc Dương',
                'chapter_1' => 'Tại thung lũng Đạ Sar (Lạc Dương, Lâm Đồng), ánh nắng cao nguyên dịu nhẹ kết hợp nhiệt độ ban đêm se lạnh quanh năm tạo điều kiện lý tưởng cho giống ớt chuông Sweet Palermo Vàng phát triển sắc tố carotenoid tự nhiên và vị ngọt đạt ngưỡng đỉnh 9,6°Brix.',
                'chapter_2' => 'Vùng trồng VT-DASAR-02 quy tụ các hộ xã viên liên kết HTX Tân Tiến cùng đồng bào K\'Ho bản địa. Toàn bộ quy trình xuống giống, thụ phấn bằng ong mật tự nhiên và dinh dưỡng hữu cơ vi sinh được chuẩn hóa đồng bộ qua phần mềm quản trị HTX.',
                'chapter_3' => 'Với đặc tính vỏ mỏng, giòn tan và hàm lượng Vitamin C đạt 156 mg/100g theo kiểm nghiệm QUATEST 3, Sweet Palermo Vàng được ưa chuộng ăn tươi trực tiếp như trái cây cao cấp. Mọi lô thu hoạch đều gắn mã QR truy xuất TCVN 12850:2019 và kiểm soát 100% thời gian cách ly PHI.',
                'chapter_4' => 'Hợp đồng bao tiêu dài hạn với Bách Hóa Xanh và Central Retail giúp 92% lực lượng lao động sơ chế là người địa phương có việc làm bền vững, góp phần xây dựng nông thôn mới kiểu mẫu tại huyện Lạc Dương.',
                'english_summary' => 'Cultivated in the sunlit Da Sar valley of Lam Dong highlands, Sweet Palermo Yellow captivates palates with a remarkable 9.6° Brix honey-like sweetness and crisp, thin-skinned texture ideal for fresh snacking. Backed by VietGAP certification, zero pesticide residue (45 compounds ND), and GS1 QR lot traceability, it showcases the finest sustainable highland agriculture of Da Lat.',
                'scores' => [
                    'TC-A.1.1' => [10.0, 'Vùng trồng ớt chuông vàng tập trung tại xã Đạ Sar — Lâm Đồng.'],
                    'TC-A.2.1' => [5.0, 'Lao động địa phương chiếm 92% lực lượng canh tác và sơ chế đóng gói.'],
                    'TC-A.3.1' => [10.0, 'Hợp đồng liên kết tiêu thụ dài hạn với Bách Hóa Xanh và GO!/Tops Market.'],
                    'TC-A.4.1' => [11.0, 'Đăng ký BVMT, thu gom 100% bao bì BVTV và ủ phân hữu cơ vi sinh.'],
                    'TC-B.1.1' => [6.5, 'Kênh phân phối phủ rộng tại TP.HCM, Hà Nội, Đà Nẵng và kênh HORECA.'],
                    'TC-B.1.2' => [7.0, 'Mã GTIN 8938531234028, PUC VN-LDO-PUC-002 và tem QR truy xuất đầy đủ.'],
                    'TC-B.2.1' => [7.0, 'Ấn phẩm câu chuyện sản phẩm song ngữ hoàn chỉnh gắn bản sắc Đạ Sar.'],
                    'TC-C.1.1' => [9.5, 'Độ ngọt Brix đạt 9,6°Bx, Vitamin C 156 mg/100g theo phiếu QUATEST 3.'],
                    'TC-C.2.1' => [10.0, 'Chứng nhận VietGAP Vinacert đồng bộ toàn HTX hiệu lực đến 2028.'],
                    'TC-C.2.2' => [5.0, 'Nhật ký điện tử PHI 100% an toàn, phiếu Pasteur 45 hoạt chất KPH.'],
                    'TC-C.3.1' => [4.0, 'Bảo hộ nhãn hiệu tập thể Sweet Palermo Tân Tiến & nhãn hiệu chứng nhận Đà Lạt.'],
                ],
            ],
            'OCOP-2026-DALAT-003' => [
                'unit_code' => 'VT-TRAMHANH-03',
                'self_decl_no' => '03/HTXTT-2026',
                'tccs_no' => 'TCCS 03:2025/HTXTT',
                'brix_spec' => '8,2',
                'brix_actual' => '8,9',
                'vitamin_c' => '138,5',
                'beta_carotene' => '2.450',
                'color_desc' => 'Cam tươi óng ánh giàu Beta-Carotene, thịt dày giòn, hương trái cây dịu',
                'quatest_no' => 'KT3-04923/2026/TN',
                'quatest_sample' => 'M26-04923-PAL-ORG',
                'pasteur_no' => 'PAST-LD-8823/2026',
                'pasteur_sample' => 'PT26-8823-ORG',
                'contract_no' => '19/2025/HĐ-TT-AEON',
                'partner_primary' => 'Công ty TNHH AEON Việt Nam (Siêu thị AEON Mall)',
                'partner_secondary' => 'Chuỗi Nhà hàng Ẩm thực Nhật Bản & Cửa hàng Trái cây Nhập khẩu',
                'monthly_commit' => '10 tấn/tháng (120 tấn/năm) — Cung ứng tiêu chuẩn rau quả tươi cao cấp',
                'floor_price' => 'Giá sàn bảo hiểm 66.000 VNĐ/kg (Grade A Brix ≥ 8,2°)',
                'channels' => [
                    ['channel' => 'Siêu thị tiêu chuẩn Nhật', 'partner' => 'AEON Việt Nam (TP.HCM, Bình Dương, Hà Nội)', 'coverage' => 'Hệ thống AEON toàn quốc', 'volume' => '75 tấn/năm'],
                    ['channel' => 'Chuỗi Ẩm thực & Thực dưỡng', 'partner' => 'Chuỗi nhà hàng Nhật & Healthy Food', 'coverage' => 'TP.HCM & Đà Nẵng', 'volume' => '32 tấn/năm'],
                    ['channel' => 'Thương mại điện tử', 'partner' => 'PostMart.vn & ShopeeFarm OCOP', 'coverage' => 'Toàn quốc', 'volume' => '13 tấn/năm'],
                ],
                'story_no' => 'CCSP-03/2026/HTXTT',
                'story_title' => 'SWEET PALERMO CAM CẦU ĐẤT — SẮC CAM GIÀU BETA-CAROTENE XỨ LẠNH',
                'story_subtitle' => 'Dinh dưỡng vàng từ vùng nông nghiệp công nghệ cao Cầu Đất – Trạm Hành',
                'chapter_1' => 'Được ươm trồng tại vùng đồi Cầu Đất – Trạm Hành (VT-TRAMHANH-03) ở độ cao trên 1.600m quanh năm mây phủ, giống ớt chuông Sweet Palermo Cam tích tụ hàm lượng Beta-Carotene tự nhiên đạt 2.450 µg/100g cùng vị ngọt thanh 8,9°Brix.',
                'chapter_2' => '100% xã viên trực tiếp đứng vườn áp dụng quản lý dịch hại tổng hợp IPM bằng thiên địch tự nhiên (bọ xít bắt mồi Orius), giảm tối đa thuốc hóa học và tuân thủ quy trình hậu kiểm ICS 3 cấp của HTX Tân Tiến.',
                'chapter_3' => 'Mỗi khay 500g được phân loại cảm quan Grade A, đóng gói màng sinh học tự hủy đạt chuẩn NĐ 43/2017/NĐ-CP và gắn mã GTIN 8938531234035 cùng mã QR truy xuất tức thời đến từng ngày bón phân, ngày phun và ngày thu hoạch an toàn.',
                'chapter_4' => 'Sản phẩm hướng tới nhóm gia đình trẻ và ẩm thực thực dưỡng cao cấp, khẳng định năng lực sản xuất nông sản sạch đạt tiêu chuẩn khắt khe của chuỗi siêu thị Nhật Bản ngay tại Đà Lạt.',
                'english_summary' => 'Nurtured at over 1,600 meters in Cau Dat – Tram Hanh, Da Lat, Sweet Palermo Orange is rich in natural Beta-Carotene (2,450 µg/100g) and crisp 8.9° Brix sweetness. Cultivated using biological IPM pest management, VietGAP standards, and verified zero pesticide residues, it serves health-conscious consumers and modern retail chains across Vietnam.',
                'scores' => [
                    'TC-A.1.1' => [10.0, 'Vùng trồng ớt chuông cam tập trung tại Cầu Đất – Trạm Hành & Phường 12 Đà Lạt.'],
                    'TC-A.2.1' => [5.0, '100% xã viên HTX trực tiếp đứng vườn canh tác.'],
                    'TC-A.3.1' => [8.5, 'Ký hợp đồng liên kết cung ứng ổn định cho AEON Việt Nam & chuỗi ẩm thực Nhật.'],
                    'TC-A.4.1' => [11.0, 'Thực hiện đăng ký môi trường và thu gom 100% bao gói thuốc BVTV.'],
                    'TC-B.1.1' => [6.5, 'Phân phối tại AEON, cửa hàng nông sản sạch và sàn TMĐT PostMart.'],
                    'TC-B.1.2' => [6.5, 'Tem nhãn chuẩn NĐ 43/2017, mã GTIN 8938531234035 & QR truy xuất lô hàng.'],
                    'TC-B.2.1' => [7.0, 'Ấn phẩm câu chuyện sản phẩm giàu Beta-Carotene vùng Cầu Đất hoàn chỉnh.'],
                    'TC-C.1.1' => [8.5, 'Độ ngọt Brix 8,9°Bx, Beta-Carotene 2.450 µg/100g theo phiếu QUATEST 3.'],
                    'TC-C.2.1' => [10.0, 'Giấy chứng nhận VietGAP đồng bộ toàn HTX hiệu lực đến 17/02/2028.'],
                    'TC-C.2.2' => [5.0, 'Kiểm soát chặt danh mục BVTV, PHI 100% an toàn, Pasteur 45 hoạt chất KPH.'],
                    'TC-C.3.1' => [4.0, 'Sử dụng nhãn hiệu tập thể Sweet Palermo Tân Tiến & nhãn hiệu chứng nhận Đà Lạt.'],
                ],
            ],
            'OCOP-2026-DALAT-004' => [
                'unit_code' => null,
                'self_decl_no' => '04/HTXTT-2026',
                'tccs_no' => 'TCCS 04:2025/HTXTT',
                'brix_spec' => '8,5',
                'brix_actual' => '9,2',
                'vitamin_c' => '145,5',
                'beta_carotene' => '1.780',
                'color_desc' => 'Tuyển chọn đồng đều 3 màu Đỏ – Vàng – Cam (tỷ lệ 1:1:1), đóng hộp quà Kraft quai xách sang trọng',
                'quatest_no' => 'KT3-04924/2026/TN',
                'quatest_sample' => 'M26-04924-PAL-TRIO',
                'pasteur_no' => 'PAST-LD-8824/2026',
                'pasteur_sample' => 'PT26-8824-TRIO',
                'contract_no' => '25/2025/HĐ-TT-GIFT',
                'partner_primary' => 'Hệ thống Showroom Đặc sản Đà Lạt & Du lịch Canh nông Lâm Đồng',
                'partner_secondary' => 'Kênh Quà tặng Doanh nghiệp & Siêu thị Cao cấp Annam Gourmet',
                'monthly_commit' => '3.500 hộp/tháng (4,2 tấn/tháng — Cao điểm Lễ Tết đạt 12.000 hộp/tháng)',
                'floor_price' => 'Giá bán sỉ 125.000 VNĐ/hộp 1,2kg (Bảo đảm biên lợi nhuận gia tăng +25% cho xã viên)',
                'channels' => [
                    ['channel' => 'Quà tặng Du lịch Đà Lạt', 'partner' => 'Showroom HTX, Sân bay Liên Khương & Trạm dừng chân', 'coverage' => 'TP. Đà Lạt & Lâm Đồng', 'volume' => '24.000 hộp/năm'],
                    ['channel' => 'Quà biếu Doanh nghiệp', 'partner' => 'Đối tác doanh nghiệp & Ngân hàng dịp Lễ, Tết', 'coverage' => 'TP.HCM & Hà Nội', 'volume' => '15.000 hộp/năm'],
                    ['channel' => 'Bán lẻ cao cấp & TMĐT', 'partner' => 'Annam Gourmet, PostMart.vn & ShopeeMall', 'coverage' => 'Toàn quốc', 'volume' => '8.000 hộp/năm'],
                ],
                'story_no' => 'CCSP-04/2026/HTXTT',
                'story_title' => 'HỘP QUÀ SWEET PALERMO TRIO — TAM SẮC NGỌT LÀNH TỪ ĐẤT SƯƠNG MÙ',
                'story_subtitle' => 'Tinh hoa 03 sắc màu nông sản công nghệ cao Đà Lạt trong thiết kế hộp quà sinh học',
                'chapter_1' => 'Lấy cảm hứng từ bức tranh rực rỡ của thành phố ngàn hoa, Hộp quà biếu Nông sản Sweet Palermo Trio kết hợp hài hòa 03 giống ớt chuông ngọt tinh tuyển nhất của HTX Tân Tiến: Đỏ Ruby nồng nàn, Vàng Nắng cao nguyên và Cam Beta-Carotene thanh khiết.',
                'chapter_2' => 'Mỗi hộp quà 1,2 kg được tổ sơ chế của con em xã viên địa phương tuyển chọn thủ công từng trái đạt chuẩn cảm quan Grade A (trọng lượng 110–150g/trái, cuống xanh tươi, độ đồng đều > 92%) và xếp lớp trong hộp giấy Kraft quai xách sinh học không nhựa dùng một lần.',
                'chapter_3' => 'Trên mặt hộp tích hợp mã GTIN GS1 8938531234042 và mã QR Truy xuất điện tử (TCVN 12850:2019), cho phép du khách và người nhận quà quét điện thoại để xem toàn bộ vùng trồng nhà kính, chứng nhận VietGAP Vinacert và phiếu kiểm nghiệm QUATEST 3 không dư lượng BVTV.',
                'chapter_4' => 'Dòng sản phẩm quà tặng nâng giá trị gia tăng nông sản Đà Lạt thêm 25–30%, tạo thêm việc làm đóng gói mỹ thuật cho nữ xã viên và góp phần quảng bá hình ảnh du lịch canh nông tỉnh Lâm Đồng.',
                'english_summary' => 'Designed as an iconic highland gift box from Da Lat, the Sweet Palermo Trio brings together three hand-selected VietGAP varieties — Ruby Red, Highland Gold, and Beta-Carotene Orange — inside an eco-friendly Kraft carrier box. With 9.2° Brix average sweetness and full QR traceability, it transforms fresh farm produce into a meaningful, sustainable Vietnamese agricultural gift.',
                'scores' => [
                    'TC-A.1.1' => [10.0, '100% ba màu ớt thu hoạch từ vùng nhà kính công nghệ cao của HTX Tân Tiến.'],
                    'TC-A.2.1' => [4.5, 'Tổ sơ chế tuyển chọn và đóng gói quà tặng 100% là con em xã viên địa phương.'],
                    'TC-A.3.1' => [7.5, 'Hợp đồng phân phối quà tặng du lịch & doanh nghiệp ổn định quanh năm.'],
                    'TC-A.4.1' => [11.0, 'Hộp giấy Kraft quai xách sinh học tái chế 100%, không dùng khay xốp nhựa.'],
                    'TC-B.1.1' => [6.0, 'Phân phối tại showroom du lịch Đà Lạt, Annam Gourmet và sàn TMĐT OCOP.'],
                    'TC-B.1.2' => [6.5, 'Thiết kế hộp quà mỹ thuật chuẩn NĐ 43/2017 kèm GTIN 8938531234042 & tem QR.'],
                    'TC-B.2.1' => [7.5, 'Câu chuyện "Tam sắc ngọt lành từ đất sương mù" gắn kết du lịch canh nông Đà Lạt.'],
                    'TC-C.1.1' => [8.5, 'Đạt chuẩn cảm quan 3 màu đồng đều, độ Brix 9,2°Bx theo phiếu QUATEST 3.'],
                    'TC-C.2.1' => [10.0, '100% nguyên liệu từ vùng trồng đạt chứng nhận VietGAP Vinacert.'],
                    'TC-C.2.2' => [5.0, 'Kiểm soát cách ly PHI và phiếu kiểm nghiệm Pasteur 45 hoạt chất KPH.'],
                    'TC-C.3.1' => [4.0, 'Bảo hộ nhãn hiệu tập thể Sweet Palermo Tân Tiến & nhãn hiệu chứng nhận Đà Lạt.'],
                ],
            ],
            'OCOP-2026-DONDUONG-005' => [
                'unit_code' => 'VT-DONDUONG-06',
                'self_decl_no' => '05/HTXTT-2026',
                'tccs_no' => 'TCCS 05:2026/HTXTT',
                'brix_spec' => '8,3',
                'brix_actual' => '9,0',
                'vitamin_c' => '140,2',
                'beta_carotene' => '2.380',
                'color_desc' => 'Cam rực rỡ vùng chuyên canh Đơn Dương, vỏ cứng giòn bảo quản lạnh tốt',
                'quatest_no' => 'KT3-04925/2026/TN',
                'quatest_sample' => 'M26-04925-DD-ORG',
                'pasteur_no' => 'PAST-LD-8825/2026',
                'pasteur_sample' => 'PT26-8825-DD',
                'contract_no' => '31/2026/HĐ-TT-MM',
                'partner_primary' => 'Công ty TNHH MM Mega Market Việt Nam',
                'partner_secondary' => 'Chuỗi Siêu thị Lotte Mart Việt Nam',
                'monthly_commit' => '14 tấn/tháng (168 tấn/năm) — Thu gom trực tiếp từ vùng liên kết Đơn Dương',
                'floor_price' => 'Giá sàn bảo hiểm 65.000 VNĐ/kg (Grade A vùng liên kết VT-DONDUONG-06)',
                'channels' => [
                    ['channel' => 'Hệ thống Đại siêu thị', 'partner' => 'MM Mega Market (Trạm trung chuyển Đà Lạt) & Lotte Mart', 'coverage' => 'Miền Nam & Miền Trung', 'volume' => '125 tấn/năm'],
                    ['channel' => 'Kênh xuất khẩu thử nghiệm', 'partner' => 'Đối tác thương mại nông sản sang Singapore', 'coverage' => 'Xuất khẩu đường biển lạnh', 'volume' => '28 tấn/năm'],
                    ['channel' => 'Sàn Thương mại điện tử', 'partner' => 'PostMart.vn & ShopeeFarm OCOP', 'coverage' => 'Toàn quốc', 'volume' => '15 tấn/năm'],
                ],
                'story_no' => 'CCSP-05/2026/HTXTT',
                'story_title' => 'SWEET PALERMO CAM ĐƠN DƯƠNG — MỞ RỘNG CHUỖI LIÊN KẾT NÔNG NGHIỆP XANH',
                'story_subtitle' => 'Mô hình nhân rộng công nghệ nhà màng VietGAP từ Đà Lạt sang vùng rau lớn nhất Lâm Đồng',
                'chapter_1' => 'Đơn Dương được mệnh danh là thủ phủ rau công nghệ cao lớn nhất tỉnh Lâm Đồng. Vùng liên kết VT-DONDUONG-06 của HTX Tân Tiến tận dụng nền đất phù sa cổ giàu khoáng chất kết hợp công nghệ nhà màng tưới nhỏ giọt để tạo nên dòng ớt chuông Sweet Palermo Cam có độ giòn cao, thích hợp vận chuyển đường xa.',
                'chapter_2' => 'Dự án liên kết mở rộng vụ Xuân Hè 2026 kết nối các hộ xã viên Đơn Dương vào chung hệ sinh thái quản trị số của HTX Tân Tiến: đồng nhất giống F1 chuẩn, cung ứng phân bón sinh học trả chậm không lãi suất và bao tiêu 100% đầu ra.',
                'chapter_3' => 'Mọi thửa đất tại VT-DONDUONG-06 đều được số hóa ranh giới WebGIS, ghi nhận nhật ký canh tác điện tử 10 trường (TCVN 12850:2019) và vượt qua kiểm định 45 hoạt chất thuốc BVTV không phát hiện của Viện Pasteur.',
                'chapter_4' => 'Sự thành công của vùng liên kết Đơn Dương chứng minh khả năng nhân rộng mô hình HTX kiểu mới theo Luật HTX 2023, giúp nông dân vùng lân cận tiếp cận trực tiếp chuỗi đại siêu thị MM Mega Market và hướng tới xuất khẩu chính ngạch.',
                'english_summary' => 'Expanding Tan Tien Cooperative\'s high-tech VietGAP greenhouse model into Don Duong — Lam Dong\'s premier vegetable basin — Sweet Palermo Orange Don Duong pairs crisp 9.0° Brix sweetness with high transport resilience. Digitally mapped via WebGIS and fully verified for zero pesticide residue, it empowers linked farming households to supply modern supermarkets and regional export markets.',
                'scores' => [
                    'TC-A.1.1' => [10.0, '100% vùng nguyên liệu tập trung tại vùng liên kết Đơn Dương (VT-DONDUONG-06).'],
                    'TC-A.2.1' => [4.5, '100% xã viên và lao động chăm sóc tại địa bàn huyện Đơn Dương, Lâm Đồng.'],
                    'TC-A.3.1' => [8.5, 'Hợp đồng liên kết tiêu thụ với MM Mega Market & Lotte Mart sản lượng 14 tấn/tháng.'],
                    'TC-A.4.1' => [11.0, 'Hệ thống bể chứa bao gói BVTV chuẩn TTLT 05/2016 và tưới nhỏ giọt tuần hoàn.'],
                    'TC-B.1.1' => [6.5, 'Phân phối qua MM Mega Market, Lotte Mart và sàn TMĐT PostMart.'],
                    'TC-B.1.2' => [6.5, 'Nhãn hàng hóa chuẩn NĐ 43/2017 kèm mã QR truy xuất nguồn gốc từng lô hàng.'],
                    'TC-B.2.1' => [7.0, 'Câu chuyện nhân rộng chuỗi liên kết nông nghiệp xanh vùng Đơn Dương song ngữ.'],
                    'TC-C.1.1' => [8.5, 'Độ ngọt Brix 9,0°Bx, Beta-Carotene 2.380 µg/100g theo phiếu QUATEST 3.'],
                    'TC-C.2.1' => [10.0, 'Thuộc phạm vi chứng nhận VietGAP trồng trọt toàn HTX hiệu lực đến 2028.'],
                    'TC-C.2.2' => [5.0, 'Nhật ký PHI điện tử đầy đủ, phiếu phân tích Pasteur 45 hoạt chất KPH.'],
                    'TC-C.3.1' => [4.0, 'Quyết định bảo hộ nhãn hiệu tập thể Sweet Palermo Tân Tiến & nhãn hiệu Đà Lạt.'],
                ],
            ],
        ];
    }

    private function fallbackProfileForApp(string $appNum): array
    {
        $profiles = $this->dossierProfiles();

        return $profiles['OCOP-2026-DALAT-001'];
    }
}
