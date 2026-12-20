import { CashTransaction, CashTransactionJournalLine } from '@/services/financeApi';

const ACCOUNT_NAME_MAP: Record<string, string> = {
  '111': 'Tiền mặt tại quỹ HTX',
  '112': 'Tiền gửi ngân hàng',
  '131': 'Phải thu của khách hàng',
  '136': 'Phải thu nội bộ & xã viên ứng vật tư',
  '138': 'Phải thu khác',
  '152': 'Nguyên liệu, vật liệu nông nghiệp',
  '156': 'Hàng hóa & nông sản thu mua',
  '331': 'Phải trả cho người bán',
  '336': 'Phải trả nội bộ & quyết toán xã viên',
  '411': 'Vốn góp điều lệ thành viên HTX',
  '421': 'Thặng dư chưa phân phối',
  '511': 'Doanh thu bán hàng và cung cấp dịch vụ',
  '632': 'Giá vốn hàng bán & vật tư xuất dùng',
  '642': 'Chi phí quản lý & vận hành HTX',
  '911': 'Xác định kết quả hoạt động',
};

export interface ResolvedDoubleEntry {
  isPostedLedger: boolean;
  entryNumber: string | null;
  postingDate: string | null;
  debitSummary: string;
  creditSummary: string;
  lines: CashTransactionJournalLine[];
}

/**
 * Dự kiến định khoản Nợ/Có khớp 100% quy tắc `JournalPostingService::postCashTransaction` (TT 71/2024/TT-BTC).
 */
export function buildPreviewJournalLines(params: {
  transactionType: 'INCOME' | 'EXPENSE';
  fundChannel: 'CASH_111' | 'BANK_112';
  category: string;
  counterpartyScope?: string;
  amount: number;
}): CashTransactionJournalLine[] {
  const cashAcc = params.fundChannel === 'BANK_112' ? '112' : '111';
  const cat = (params.category || '').trim().toUpperCase();
  const scope = params.counterpartyScope || 'EXTERNAL_NON_MEMBER';
  const amount = Math.abs(Number(params.amount || 0));

  if (params.transactionType === 'INCOME') {
    let creditAcc = '511';
    if (['CAPITAL_CONTRIBUTION', 'GOP_VON', 'GOP_VON_DIEU_LE', 'THU_GOP_VON'].includes(cat)) {
      creditAcc = '411';
    } else if (['THANH_TOAN_CONG_NO', 'THU_NO'].includes(cat)) {
      creditAcc = scope === 'INTERNAL_MEMBER' ? '136' : '131';
    }

    return [
      {
        account_code: cashAcc,
        account_name: ACCOUNT_NAME_MAP[cashAcc] || `Tài khoản ${cashAcc}`,
        debit_amount: amount,
        credit_amount: 0,
        partner_scope: scope,
      },
      {
        account_code: creditAcc,
        account_name: ACCOUNT_NAME_MAP[creditAcc] || `Tài khoản ${creditAcc}`,
        debit_amount: 0,
        credit_amount: amount,
        partner_scope: scope,
      },
    ];
  }

  let debitAcc = '642';
  if (['TRA_NO_NCC', 'THANH_TOAN_CONG_NO', 'TRA_NO'].includes(cat)) {
    debitAcc = scope === 'INTERNAL_MEMBER' ? '336' : '331';
  } else if (['MUA_VAT_TU', 'CHI_MUA_VAT_TU', 'NHAP_VAT_TU', 'VAT_TU', 'MATERIAL_PURCHASE'].includes(cat)) {
    debitAcc = '152';
  } else if (cat === 'QUYET_TOAN_MUA_VU') {
    debitAcc = '336';
  } else if (['PROFIT_DISTRIBUTION', 'CHIA_THANG_DU', 'PHAN_PHOI_THANG_DU'].includes(cat)) {
    debitAcc = '421';
  }

  return [
    {
      account_code: debitAcc,
      account_name: ACCOUNT_NAME_MAP[debitAcc] || `Tài khoản ${debitAcc}`,
      debit_amount: amount,
      credit_amount: 0,
      partner_scope: scope,
    },
    {
      account_code: cashAcc,
      account_name: ACCOUNT_NAME_MAP[cashAcc] || `Tài khoản ${cashAcc}`,
      debit_amount: 0,
      credit_amount: amount,
      partner_scope: scope,
    },
  ];
}

/**
 * Ưu tiên định khoản THẬT đã ghi sổ cái (`transaction.journalEntry.lines`);
 * chỉ dùng dự kiến chuẩn TT 71/2024 khi phiếu đang ở trạng thái DRAFT / APPROVED chưa ghi sổ.
 */
export function resolveTransactionDoubleEntry(tx: CashTransaction): ResolvedDoubleEntry {
  const realLines = tx.journalEntry?.lines || [];
  if (realLines.length > 0) {
    const debits = Array.from(new Set(realLines.filter((l) => l.debit_amount > 0).map((l) => `TK ${l.account_code}`)));
    const credits = Array.from(new Set(realLines.filter((l) => l.credit_amount > 0).map((l) => `TK ${l.account_code}`)));

    return {
      isPostedLedger: true,
      entryNumber: tx.journalEntry?.entry_number || null,
      postingDate: tx.journalEntry?.posting_date || tx.transactionDate,
      debitSummary: debits.join(', ') || '—',
      creditSummary: credits.join(', ') || '—',
      lines: realLines,
    };
  }

  const previewLines = buildPreviewJournalLines({
    transactionType: tx.transactionType,
    fundChannel: tx.fundChannel || (tx.paymentMethod === 'BANK_TRANSFER' ? 'BANK_112' : 'CASH_111'),
    category: tx.category,
    counterpartyScope: tx.counterpartyScope,
    amount: tx.amount,
  });

  const debits = previewLines.filter((l) => l.debit_amount > 0).map((l) => `TK ${l.account_code}`);
  const credits = previewLines.filter((l) => l.credit_amount > 0).map((l) => `TK ${l.account_code}`);

  return {
    isPostedLedger: false,
    entryNumber: null,
    postingDate: null,
    debitSummary: debits.join(', ') || '—',
    creditSummary: credits.join(', ') || '—',
    lines: previewLines,
  };
}
