<?php

namespace Modules\Finance\Application\Services;

use App\Shared\Domain\Exceptions\DomainException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Modules\Audit\Application\Services\AuditService;
use Modules\Finance\Infrastructure\Persistence\Models\CashTransactionModel;
use Modules\Finance\Infrastructure\Persistence\Models\JournalEntryModel;
use Modules\Report\Application\Services\FinancialStatementService;

/**
 * Đóng gói & Lưu trữ Hồ sơ Sổ sách Kế toán bất biến theo Kỳ / Niên độ lên MinIO (fallback an toàn sang local).
 * Tuân thủ Nguyên tắc A (Tenant Isolation) và Nguyên tắc E.4 (An toàn Fallback MinIO offline).
 */
class AccountingArchiveService
{
    public function __construct(
        private readonly AccountingPeriodService $periodService,
        private readonly FinancialStatementService $financialStatementService,
        private readonly ReceivablePayableService $receivablePayableService,
        private readonly AuditService $auditService
    ) {}

    public function archivePeriod(string $periodId): array
    {
        $period = $this->periodService->findPeriodOrFail($periodId);
        if ($period->status !== 'CLOSED') {
            throw new DomainException(
                "Chỉ được đóng gói lưu trữ cho kỳ kế toán đã khóa sổ (CLOSED). Kỳ [{$period->period_code}] hiện đang ở trạng thái [{$period->status}].",
                'PERIOD_NOT_CLOSED_FOR_ARCHIVE',
                null,
                422
            );
        }

        $coopId = $period->cooperative_id;
        $startDate = $period->start_date->format('Y-m-d');
        $endDate = $period->end_date->format('Y-m-d');
        $year = (int) substr($endDate, 0, 4);

        // 1. Thu thập trọn bộ dữ liệu kế toán của kỳ (cô lập cứng theo cooperative_id)
        $balancesData = $this->periodService->getPeriodBalances($period->id);
        $statements = $this->financialStatementService->generateStatements($year, $coopId, $endDate);
        $debtsAsOf = $this->receivablePayableService->getDebtSummary(['as_of_date' => $endDate]);

        $cashTransactions = CashTransactionModel::withoutTenantScope()
            ->where('cooperative_id', $coopId)
            ->whereDate('transaction_date', '>=', $startDate)
            ->whereDate('transaction_date', '<=', $endDate)
            ->orderBy('transaction_date')
            ->orderBy('created_at')
            ->get();

        $journalEntries = JournalEntryModel::withoutTenantScope()
            ->with('lines')
            ->where('cooperative_id', $coopId)
            ->where('status', 'POSTED')
            ->whereDate('posting_date', '>=', $startDate)
            ->whereDate('posting_date', '<=', $endDate)
            ->orderBy('posting_date')
            ->orderBy('created_at')
            ->get();

        $coop = DB::table('cooperatives')->where('id', $coopId)->first();

        $metadata = [
            'standard' => 'Thông tư 71/2024/TT-BTC',
            'cooperative_id' => $coopId,
            'cooperative_code' => $coop->cooperative_code ?? null,
            'cooperative_name' => $coop->legal_name ?? null,
            'period_id' => $period->id,
            'period_code' => $period->period_code,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'snapshot_hash' => $period->snapshot_hash,
            'cash_transactions_count' => $cashTransactions->count(),
            'journal_entries_count' => $journalEntries->count(),
            'archived_at' => now()->toIso8601String(),
        ];

        // 2. Tạo tệp ZIP chứa trọn bộ sổ sách (fallback sang JSON nếu PHP không có ZipArchive)
        $safeCode = preg_replace('/[^A-Za-z0-9_-]/', '_', $period->period_code) ?: 'PERIOD';
        $timestamp = now()->format('Ymd_His');

        if (class_exists(\ZipArchive::class)) {
            $tmpZip = tempnam(sys_get_temp_dir(), 'htx_arch_');
            $zip = new \ZipArchive;
            if ($zip->open($tmpZip, \ZipArchive::CREATE | \ZipArchive::OVERWRITE) !== true) {
                throw new DomainException('Không thể khởi tạo gói lưu trữ ZIP sổ sách kế toán', 'ARCHIVE_CREATE_FAILED', null, 500);
            }

            $zip->addFromString('00_metadata.json', (string) json_encode($metadata, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
            $zip->addFromString('01_bang_can_doi_sps_S05_HTX.csv', $this->buildBalancesCsv($balancesData['balances']));
            $zip->addFromString('02_so_quy_S07_HTX.csv', $this->buildCashbookCsv($cashTransactions));
            $zip->addFromString('03_so_nhat_ky_chung_TT71.csv', $this->buildJournalCsv($journalEntries));
            $zip->addFromString('04_bctc_B01_B02_B03_HTX.json', (string) json_encode($statements, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
            $zip->addFromString('05_tong_hop_cong_no_tai_ngay_chot.json', (string) json_encode($debtsAsOf, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
            $zip->close();

            $binary = (string) file_get_contents($tmpZip);
            @unlink($tmpZip);
            $extension = 'zip';
        } else {
            $binary = (string) json_encode([
                'metadata' => $metadata,
                'trial_balance' => $balancesData,
                'financial_statements' => $statements,
                'debts_as_of_end_date' => $debtsAsOf,
            ], JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);
            $extension = 'json';
        }

        $archiveHash = hash('sha256', $binary);
        $relativePath = "accounting-archives/{$coopId}/{$safeCode}_{$timestamp}.{$extension}";

        // 3. Lưu lên MinIO (hoặc disk cấu hình) với fallback an toàn sang local (Nguyên tắc E.4)
        $targetDisk = (string) config('filesystems.evidence_disk', 'local');
        $usedDisk = $targetDisk;

        try {
            $written = Storage::disk($targetDisk)->put($relativePath, $binary);
            if (!$written) {
                throw new \RuntimeException("Storage::disk({$targetDisk})->put returned false");
            }
        } catch (\Throwable $e) {
            $usedDisk = 'local';
            Storage::disk('local')->put($relativePath, $binary);
        }

        $period->update([
            'archive_disk' => $usedDisk,
            'archive_path' => $relativePath,
            'archive_hash' => $archiveHash,
            'archived_at' => now(),
        ]);

        $this->auditService->log(
            action: 'ACCOUNTING_PERIOD_ARCHIVED',
            entityType: 'AccountingPeriod',
            entityId: $period->id,
            after: [
                'period_code' => $period->period_code,
                'archive_disk' => $usedDisk,
                'archive_path' => $relativePath,
                'archive_hash' => $archiveHash,
                'size_bytes' => strlen($binary),
            ],
            cooperativeId: $coopId
        );

        return [
            'period_id' => $period->id,
            'period_code' => $period->period_code,
            'archive_disk' => $usedDisk,
            'archive_path' => $relativePath,
            'archive_hash' => $archiveHash,
            'archived_at' => $period->archived_at?->toIso8601String(),
            'size_bytes' => strlen($binary),
            'files_included' => [
                '00_metadata.json',
                '01_bang_can_doi_sps_S05_HTX.csv',
                '02_so_quy_S07_HTX.csv',
                '03_so_nhat_ky_chung_TT71.csv',
                '04_bctc_B01_B02_B03_HTX.json',
                '05_tong_hop_cong_no_tai_ngay_chot.json',
            ],
        ];
    }

    public function readArchiveForDownload(string $periodId): array
    {
        $period = $this->periodService->findPeriodOrFail($periodId);
        if (empty($period->archive_path)) {
            throw new DomainException("Kỳ kế toán [{$period->period_code}] chưa được đóng gói lưu trữ.", 'ARCHIVE_NOT_FOUND', null, 404);
        }

        $preferredDisk = $period->archive_disk ?: (string) config('filesystems.evidence_disk', 'local');
        $content = null;

        try {
            if (Storage::disk($preferredDisk)->exists($period->archive_path)) {
                $content = Storage::disk($preferredDisk)->get($period->archive_path);
            }
        } catch (\Throwable $e) {
            $content = null;
        }

        if ($content === null && $preferredDisk !== 'local') {
            if (Storage::disk('local')->exists($period->archive_path)) {
                $content = Storage::disk('local')->get($period->archive_path);
            }
        }

        if ($content === null) {
            throw new DomainException('Không tìm thấy tệp gói lưu trữ kế toán trên kho lưu trữ.', 'ARCHIVE_FILE_MISSING', null, 404);
        }

        $actualHash = hash('sha256', $content);
        if (!empty($period->archive_hash) && !hash_equals($period->archive_hash, $actualHash)) {
            throw new DomainException(
                'Cảnh báo toàn vẹn dữ liệu: Mã băm SHA-256 của gói lưu trữ không khớp với niêm phong!',
                'ARCHIVE_INTEGRITY_MISMATCH',
                ['expected' => $period->archive_hash, 'actual' => $actualHash],
                409
            );
        }

        $filename = basename($period->archive_path);
        $mimeType = str_ends_with($filename, '.zip') ? 'application/zip' : 'application/json';

        return [
            'filename' => $filename,
            'mime_type' => $mimeType,
            'content' => $content,
            'sha256' => $actualHash,
        ];
    }

    private function buildBalancesCsv(array $balances): string
    {
        $lines = ["\xEF\xBB\xBFMa_TK,Ten_Tai_Khoan,Du_Dau_Ky_No,Du_Dau_Ky_Co,Phat_Sinh_No,Phat_Sinh_Co,Du_Cuoi_Ky_No,Du_Cuoi_Ky_Co"];
        foreach ($balances as $b) {
            $lines[] = implode(',', [
                $this->csvEscape($b['account_code']),
                $this->csvEscape($b['account_name']),
                $b['opening_debit'],
                $b['opening_credit'],
                $b['period_debit'],
                $b['period_credit'],
                $b['closing_debit'],
                $b['closing_credit'],
            ]);
        }

        return implode("\r\n", $lines);
    }

    private function buildCashbookCsv($cashTransactions): string
    {
        $lines = ["\xEF\xBB\xBFNgay_CT,So_Phieu,Loai,Kenh_Quy,Hang_Muc,Doi_Tuong,So_Tien,Trang_Thai,Dien_Giai"];
        foreach ($cashTransactions as $tx) {
            $lines[] = implode(',', [
                $this->csvEscape($tx->transaction_date?->format('Y-m-d') ?? ''),
                $this->csvEscape($tx->voucher_number),
                $this->csvEscape($tx->transaction_type),
                $this->csvEscape($tx->fund_channel ?? 'CASH_111'),
                $this->csvEscape($tx->category),
                $this->csvEscape($tx->payer_payee ?? ''),
                $tx->amount,
                $this->csvEscape($tx->status),
                $this->csvEscape($tx->description ?? ''),
            ]);
        }

        return implode("\r\n", $lines);
    }

    private function buildJournalCsv($journalEntries): string
    {
        $lines = ["\xEF\xBB\xBFSo_But_Toan,Ngay_Ghi_So,Nghiep_Vu,Ma_TK,Phat_Sinh_No,Phat_Sinh_Co,Pham_Vi_Doi_Tuong,Dien_Giai"];
        foreach ($journalEntries as $je) {
            foreach ($je->lines as $l) {
                $lines[] = implode(',', [
                    $this->csvEscape($je->entry_number),
                    $this->csvEscape($je->posting_date?->format('Y-m-d') ?? ''),
                    $this->csvEscape($je->source_type),
                    $this->csvEscape($l->account_code),
                    $l->debit_amount,
                    $l->credit_amount,
                    $this->csvEscape($l->partner_scope ?? ''),
                    $this->csvEscape($je->description ?? ''),
                ]);
            }
        }

        return implode("\r\n", $lines);
    }

    private function csvEscape(string $value): string
    {
        // Neutralize CSV formula injection (Excel / LibreOffice Calc)
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            $value = "'".$value;
        }

        return '"'.str_replace('"', '""', $value).'"';
    }
}
