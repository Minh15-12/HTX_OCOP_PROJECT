import { apiClient, createIdempotencyKey } from './apiClient';
import { getVietnamDateString } from '@/utils/formatters';

export interface CashTransactionJournalLine {
  account_code: string;
  account_name: string;
  debit_amount: number;
  credit_amount: number;
  partner_scope?: string | null;
}

export interface CashTransactionJournalEntry {
  id: string;
  entry_number: string;
  posting_date: string;
  source_type: string;
  status: string;
  lines: CashTransactionJournalLine[];
}

export interface CashTransaction {
  id: string;
  voucherNumber: string;
  transactionType: 'INCOME' | 'EXPENSE';
  category: string;
  amount: number;
  transactionDate: string;
  personName: string;
  description: string;
  status: 'DRAFT' | 'APPROVED' | 'POSTED' | 'REVERSED';
  paymentMethod: 'CASH' | 'BANK_TRANSFER';
  fundChannel?: 'CASH_111' | 'BANK_112';
  counterpartyScope?: string;
  reversalOfId?: string | null;
  cooperativeId?: string;
  cooperativeName?: string;
  runningBalance?: number | null;
  journalEntry?: CashTransactionJournalEntry | null;
}

export interface PeriodSummary {
  date_from: string | null;
  date_to: string | null;
  period_code: string | null;
  opening_balance: number;
  period_income: number;
  period_expense: number;
  net_change: number;
  closing_balance: number;
  cash_111_closing: number;
  bank_112_closing: number;
}

export interface CashTransactionsQuery {
  page?: number;
  per_page?: number;
  transaction_type?: 'INCOME' | 'EXPENSE' | '';
  status?: 'DRAFT' | 'APPROVED' | 'POSTED' | 'REVERSED' | '';
  category?: string;
  fund_channel?: 'CASH_111' | 'BANK_112' | '';
  search?: string;
  date_from?: string;
  date_to?: string;
  year?: number | '';
  quarter?: number | '';
  month?: number | '';
  accounting_period_id?: string;
  sort?: string;
}

export interface CashTransactionsPagedResult {
  items: CashTransaction[];
  cashBreakdown: { cash_111: number; bank_112: number; total: number } | null;
  periodSummary: PeriodSummary | null;
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface ReceivablePayable {
  id: string;
  debtCode?: string;
  debtType: 'RECEIVABLE' | 'PAYABLE';
  debtorName: string;
  totalAmount: number;
  remainingAmount: number;
  dueDate: string;
  status: 'OPEN' | 'PARTIALLY_SETTLED' | 'SETTLED' | 'PENDING' | 'PARTIAL';
  description: string;
  crop_season_id?: string | null;
  crop_season_name?: string | null;
  counterparty_id?: string | null;
}

export interface ReceivablePayablesQuery {
  crop_season_id?: string;
  member_id?: string;
  debt_type?: 'RECEIVABLE' | 'PAYABLE' | '';
  status?: string;
  date_from?: string;
  date_to?: string;
  year?: number | '';
  as_of_date?: string;
  search?: string;
  per_page?: number;
}

export interface SurplusPlan {
  id: string;
  fiscalYear: number;
  planName: string;
  totalNetProfit: number;
  reserveFundAmount: number;
  memberShareAmount: number;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED';
}

export interface HarvestSettlementRecord {
  id: string;
  settlement_batch_id?: string | null;
  settlement_date: string;
  amount: number;
  gross_amount?: number;
  debt_offset?: number;
  service_fee?: number;
  service_fee_rate?: number;
  net_payout?: number;
  fund_channel?: 'CASH_111' | 'BANK_112' | 'PAYABLE_336';
  payment_method: string;
  note?: string;
  debt_code: string;
  crop_season_id?: string | null;
  season_name?: string | null;
  member_id?: string;
  member_name: string;
  bank_name?: string | null;
  bank_account?: string | null;
  voucher_number: string;
  status: string;
}

export interface HarvestSettlementsQuery {
  crop_season_id?: string;
  member_id?: string;
  date_from?: string;
  date_to?: string;
  year?: number | '';
  status?: string;
  search?: string;
}

export interface SettleSeasonPayload {
  season_id: string;
  member_id: string;
  grade_a_price?: number;
  grade_b_price?: number;
  service_fee_rate?: number;
  fund_channel?: 'CASH_111' | 'BANK_112' | 'PAYABLE_336';
}

export interface SettleSeasonResult {
  season_id: string;
  member_id: string;
  season_name: string;
  harvest_count: number;
  total_grade_a_kg: number;
  total_grade_b_kg: number;
  total_reject_kg: number;
  grade_a_price: number;
  grade_b_price: number;
  gross_produce_value: number;
  service_fee: number;
  total_debt_offset: number;
  net_payout: number;
  remaining_member_debt: number;
}

export interface AccountingPeriodRecord {
  id: string;
  cooperative_id: string;
  period_code: string;
  start_date: string;
  end_date: string;
  status: 'OPEN' | 'CLOSED';
  closed_by?: string | null;
  closed_at?: string | null;
  snapshot_hash?: string | null;
  balances_count?: number;
  closing_journal_entry_id?: string | null;
  reopened_by?: string | null;
  reopened_at?: string | null;
  reopen_reason?: string | null;
  archive_disk?: string | null;
  archive_path?: string | null;
  archive_hash?: string | null;
  archived_at?: string | null;
}

export interface PreCloseCheckItem {
  key: string;
  label: string;
  passed: boolean;
  message: string;
  details?: any;
}

export interface PreCloseChecklistResult {
  period_id: string;
  period_code: string;
  start_date: string;
  end_date: string;
  status: 'OPEN' | 'CLOSED';
  can_close: boolean;
  checks: PreCloseCheckItem[];
  summary_preview: {
    total_debit: number;
    total_credit: number;
    cash_111_closing: number;
    bank_112_closing: number;
    unposted_vouchers_count: number;
  };
}

export interface PeriodBalanceRow {
  account_code: string;
  account_name: string;
  opening_debit: number;
  opening_credit: number;
  period_debit: number;
  period_credit: number;
  closing_debit: number;
  closing_credit: number;
}

export interface PeriodBalancesResult {
  period_id: string;
  period_code: string;
  start_date: string;
  end_date: string;
  status: 'OPEN' | 'CLOSED';
  is_sealed: boolean;
  snapshot_hash?: string | null;
  hash_verified?: boolean | null;
  totals: {
    opening_debit: number;
    opening_credit: number;
    period_debit: number;
    period_credit: number;
    closing_debit: number;
    closing_credit: number;
  };
  balances: PeriodBalanceRow[];
}

export interface YearEndCloseResult {
  financial_year: number;
  already_closed: boolean;
  entry_id: string;
  entry_number: string;
  posting_date: string;
  lines_count: number;
  net_surplus_transferred: number;
}

export interface PeriodArchiveResult {
  period_id: string;
  period_code: string;
  archive_disk: string;
  archive_path: string;
  archive_hash: string;
  archived_at: string;
  size_bytes: number;
  files_included: string[];
}

export interface JournalEntryLine {
  account_code: string;
  debit_amount: number;
  credit_amount: number;
  member_id?: string | null;
  partner_scope?: string | null;
}

export interface JournalEntryRecord {
  id: string;
  entry_number: string;
  posting_date: string;
  source_type: string;
  source_id?: string | null;
  description: string;
  status: string;
  lines: JournalEntryLine[];
}

export interface JournalQueryParams {
  page?: number;
  per_page?: number;
  source_type?: string;
  year?: number | '';
  date_from?: string;
  date_to?: string;
  account_code?: string;
  search?: string;
}

export interface BatchSettleSeasonPayload {
  season_id: string;
  member_ids: string[];
  grade_a_price?: number;
  grade_b_price?: number;
  service_fee_rate?: number;
  fund_channel?: 'CASH_111' | 'BANK_112' | 'PAYABLE_336';
}

export interface BatchSettleSeasonResult {
  season_id: string;
  fund_channel: string;
  totals: {
    requested_count: number;
    succeeded_count: number;
    failed_count: number;
    total_grade_a_kg: number;
    total_grade_b_kg: number;
    gross_produce_value: number;
    service_fee: number;
    total_debt_offset: number;
    net_payout: number;
  };
  succeeded: Array<SettleSeasonResult & { member_id: string; member_code: string; member_name: string }>;
  failed: Array<{ member_id: string; member_code: string; member_name: string; error_code: string; message: string }>;
}

export interface CashBookLedgerEntry {
  id: string;
  transaction_date: string;
  voucher_number: string;
  receipt_voucher: string | null;
  payment_voucher: string | null;
  payer_payee: string;
  category: string;
  description: string;
  status: string;
  is_reversal: boolean;
  contra_accounts: string[];
  journal_entry_number: string | null;
  receipt_amount: number;
  payment_amount: number;
  running_balance: number;
}

export interface CashBookLedgerResult {
  book_code: 'S05-HTX' | 'S07-HTX';
  book_name: string;
  fund_channel: 'CASH_111' | 'BANK_112';
  account_code: string;
  date_from: string | null;
  date_to: string | null;
  period_code: string | null;
  opening_balance: number;
  total_receipt: number;
  total_payment: number;
  closing_balance: number;
  gl_closing_balance: number;
  reconciliation_diff: number;
  is_reconciled: boolean;
  entries_count: number;
  entries: CashBookLedgerEntry[];
}

export interface AccountLedgerOption {
  account_code: string;
  account_name: string;
  account_type: string;
  normal_balance: string;
  track_member: boolean;
}

export interface AccountLedgerEntry {
  line_id: string;
  entry_number: string;
  posting_date: string;
  source_type: string;
  description: string;
  account_code: string;
  contra_accounts: string[];
  member_id: string | null;
  member_name: string | null;
  partner_scope: string | null;
  debit_amount: number;
  credit_amount: number;
  running_debit: number;
  running_credit: number;
}

export interface AccountLedgerResult {
  account: {
    account_code: string;
    account_name: string;
    account_type: string;
    normal_balance: string;
  };
  date_from: string | null;
  date_to: string | null;
  member_id: string | null;
  opening_debit: number;
  opening_credit: number;
  period_debit: number;
  period_credit: number;
  closing_debit: number;
  closing_credit: number;
  entries_count: number;
  entries: AccountLedgerEntry[];
  accounts: AccountLedgerOption[];
}

export interface SeasonFinancialMemberRow {
  member_id: string;
  member_code: string;
  member_name: string;
  settled_harvests: number;
  unsettled_harvests: number;
  grade_a_kg: number;
  grade_b_kg: number;
  unsettled_grade_a_kg: number;
  unsettled_grade_b_kg: number;
  held_excess_kg: number;
  gross_settled_value: number;
  service_fee: number;
  debt_offset: number;
  net_payout: number;
  receivable_outstanding: number;
}

export interface SeasonFinancialRow {
  season_id: string;
  season_name: string;
  crop: string;
  status: string;
  start_date: string | null;
  expected_end_date: string | null;
  production_unit_name: string | null;
  total_harvests: number;
  settled_harvests: number;
  unsettled_harvests: number;
  total_grade_a_kg: number;
  total_grade_b_kg: number;
  total_reject_kg: number;
  over_quota_held_kg: number;
  gross_produce_value: number;
  service_fee: number;
  debt_offset: number;
  net_payout_cash: number;
  net_payout_bank: number;
  net_payout_payable_336: number;
  total_net_payout: number;
  receivable_original: number;
  receivable_outstanding: number;
  debt_recovery_rate_pct: number;
  payable_outstanding: number;
  members: SeasonFinancialMemberRow[];
}

export interface SeasonFinancialSummaryResult {
  selected_season_id: string | null;
  totals: {
    total_seasons: number;
    total_harvests: number;
    settled_harvests: number;
    unsettled_harvests: number;
    total_grade_a_kg: number;
    total_grade_b_kg: number;
    total_reject_kg: number;
    over_quota_held_kg: number;
    gross_produce_value: number;
    service_fee: number;
    debt_offset: number;
    net_payout_cash: number;
    net_payout_bank: number;
    net_payout_payable_336: number;
    total_net_payout: number;
    receivable_original: number;
    receivable_outstanding: number;
    debt_recovery_rate_pct: number;
    payable_outstanding: number;
  };
  seasons: SeasonFinancialRow[];
}

export const mapApiCashTransactionToFrontend = (item: any): CashTransaction => {
  const rawType = String(item.transaction_type || item.type || '').toUpperCase();
  const normalizedType: 'INCOME' | 'EXPENSE' =
    rawType === 'INCOME' || rawType === 'RECEIPT'
      ? 'INCOME'
      : rawType === 'EXPENSE' || rawType === 'PAYMENT'
      ? 'EXPENSE'
      : Number(item.amount || 0) < 0
      ? 'EXPENSE'
      : 'INCOME';

  const paymentMethod: 'CASH' | 'BANK_TRANSFER' =
    item.payment_method === 'BANK_TRANSFER' ||
    item.evidence_reference?.payment_method === 'BANK_TRANSFER' ||
    item.fund_channel === 'BANK_112'
      ? 'BANK_TRANSFER'
      : 'CASH';

  return {
    id: item.id,
    voucherNumber: item.voucher_number || item.voucherNumber || item.code || item.id,
    transactionType: normalizedType,
    category: item.category || 'Thu chi nghiệp vụ',
    amount: Math.abs(Number(item.amount || 0)),
    transactionDate:
      item.transaction_date || item.created_at
        ? String(item.transaction_date || item.created_at).slice(0, 10)
        : getVietnamDateString(),
    personName:
      item.payer_payee ||
      item.member_name ||
      item.person_name ||
      item.personName ||
      item.creator_name ||
      'Kế toán HTX',
    description: item.description || item.note || '',
    status: (item.status || 'POSTED') as CashTransaction['status'],
    paymentMethod,
    fundChannel: (item.fund_channel || (paymentMethod === 'BANK_TRANSFER' ? 'BANK_112' : 'CASH_111')) as
      | 'CASH_111'
      | 'BANK_112',
    counterpartyScope: item.counterparty_scope,
    reversalOfId: item.reversal_of_id || null,
    cooperativeId: item.cooperative_id,
    cooperativeName: item.cooperative_name,
    runningBalance:
      item.running_balance !== undefined && item.running_balance !== null
        ? Number(item.running_balance)
        : null,
    journalEntry: item.journal_entry || null,
  };
};

function compactParams(params?: Record<string, any>): Record<string, any> {
  if (!params) return {};
  const cleaned: Record<string, any> = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      cleaned[k] = v;
    }
  });
  return cleaned;
}

export const financeApi = {
  // Cash Transactions
  async getCashTransactions(params?: CashTransactionsQuery): Promise<CashTransaction[]> {
    const res = await apiClient.get<any>('/cash-transactions', {
      params: { per_page: params?.per_page ?? 100, ...compactParams(params) },
    });
    const data = Array.isArray(res.data) ? res.data : res.data?.data || [];
    return data.map(mapApiCashTransactionToFrontend);
  },

  async createCashTransaction(payload: {
    transaction_type: 'INCOME' | 'EXPENSE';
    category: string;
    amount: number;
    transaction_date?: string;
    description?: string;
    payer_payee?: string;
    person_name?: string;
    payment_method?: 'CASH' | 'BANK_TRANSFER';
    fund_channel?: 'CASH_111' | 'BANK_112';
    counterparty_scope?: 'INTERNAL_MEMBER' | 'EXTERNAL_NON_MEMBER';
    member_id?: string;
  }): Promise<CashTransaction> {
    const backendPayload = {
      transaction_type: payload.transaction_type,
      category: payload.category,
      amount: Number(payload.amount),
      transaction_date: payload.transaction_date || getVietnamDateString(),
      description: payload.description,
      payer_payee: payload.payer_payee || payload.person_name,
      payment_method: payload.payment_method || 'CASH',
      fund_channel:
        payload.fund_channel || (payload.payment_method === 'BANK_TRANSFER' ? 'BANK_112' : 'CASH_111'),
      counterparty_scope: payload.counterparty_scope,
      member_id: payload.member_id || undefined,
    };
    const res = await apiClient.post<any>('/cash-transactions', backendPayload);
    return mapApiCashTransactionToFrontend(res.data?.data || res.data || res);
  },

  async approveCashTransaction(id: string, idempotencyKey?: string): Promise<CashTransaction> {
    const res = await apiClient.post<any>(
      `/cash-transactions/${id}/approve`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return mapApiCashTransactionToFrontend(res.data?.data || res.data || res);
  },

  async postCashTransaction(id: string, idempotencyKey?: string): Promise<CashTransaction> {
    const res = await apiClient.post<any>(
      `/cash-transactions/${id}/post`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return mapApiCashTransactionToFrontend(res.data?.data || res.data || res);
  },

  async reverseCashTransaction(id: string, reason: string, idempotencyKey?: string): Promise<CashTransaction> {
    const res = await apiClient.post<any>(
      `/cash-transactions/${id}/reverse`,
      { reason },
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return mapApiCashTransactionToFrontend(res.data?.data || res.data || res);
  },

  async getCashTransactionsWithMeta(params?: CashTransactionsQuery): Promise<CashTransactionsPagedResult> {
    const res: any = await apiClient.get<any>('/cash-transactions', {
      params: { per_page: params?.per_page ?? 25, ...compactParams(params) },
    });
    const rawList = Array.isArray(res)
      ? res
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res?.data?.data)
      ? res.data.data
      : [];
    const meta = res?.meta || res?.data?.meta || {};
    return {
      items: rawList.map(mapApiCashTransactionToFrontend),
      cashBreakdown:
        meta.cash_breakdown ||
        (meta.current_cash_balance !== undefined
          ? {
              cash_111: Number(meta.current_cash_balance || 0),
              bank_112: 0,
              total: Number(meta.current_cash_balance || 0),
            }
          : null),
      periodSummary: meta.period_summary || null,
      meta: {
        page: Number(meta.page || params?.page || 1),
        per_page: Number(meta.per_page || params?.per_page || 25),
        total: Number(meta.total ?? rawList.length),
        last_page: Number(meta.last_page || 1),
      },
    };
  },

  async getFinanceKpis(): Promise<{
    total_income: number;
    total_expense: number;
    net_balance: number;
    total_receivables: number;
    total_payables: number;
  } | null> {
    const res = await apiClient.get<any>('/reports/dashboard');
    const data = res.data?.data || res.data || res;
    return data?.finance || null;
  },

  // Receivables & Payables
  async getReceivablePayables(params?: ReceivablePayablesQuery): Promise<ReceivablePayable[]> {
    const res = await apiClient.get<any>('/receivable-payables', {
      params: { per_page: params?.per_page ?? 200, ...compactParams(params) },
    });
    const data = Array.isArray(res.data) ? res.data : res.data?.data || [];
    return data.map((item: any) => ({
      id: item.id,
      debtCode: item.debt_code || item.code || item.id,
      debtType: item.type || item.debt_type || 'RECEIVABLE',
      debtorName: item.counterparty_name || item.person_name || item.debtor_name || 'Xã viên HTX',
      totalAmount: Number(item.original_amount ?? item.total_amount ?? item.amount ?? 0),
      remainingAmount: Number(item.outstanding_amount ?? item.remaining_amount ?? item.balance ?? 0),
      dueDate: item.due_date ? String(item.due_date).slice(0, 10) : '',
      status: item.status || 'OPEN',
      description: item.description || '',
      crop_season_id: item.crop_season_id || null,
      crop_season_name: item.crop_season_name || null,
      counterparty_id: item.counterparty_id || null,
    }));
  },

  async getDebtSettlements(debtId: string): Promise<any[]> {
    const res = await apiClient.get<any>(`/receivable-payables/${debtId}/settlements`);
    return Array.isArray(res.data) ? res.data : res.data?.data || [];
  },

  async createReceivablePayable(payload: {
    debt_type: 'RECEIVABLE' | 'PAYABLE';
    counterparty_type: 'MEMBER' | 'CUSTOMER' | 'SUPPLIER' | 'OTHER';
    counterparty_name: string;
    original_amount: number;
    due_date?: string;
    counterparty_id?: string;
    description?: string;
    custom_debt_code?: string;
  }): Promise<ReceivablePayable> {
    const res = await apiClient.post<any>('/receivable-payables', payload);
    const item = res.data?.data || res.data || res;
    return {
      id: item.id,
      debtCode: item.debt_code || item.code || item.id,
      debtType: item.type || item.debt_type || payload.debt_type,
      debtorName: item.counterparty_name || payload.counterparty_name,
      totalAmount: Number(item.original_amount ?? payload.original_amount),
      remainingAmount: Number(item.outstanding_amount ?? payload.original_amount),
      dueDate: item.due_date ? String(item.due_date).slice(0, 10) : payload.due_date || '',
      status: item.status || 'PENDING',
      description: item.description || payload.description || '',
    };
  },

  // Surplus Distribution Plans
  async getSurplusPlans(): Promise<SurplusPlan[]> {
    const res: any = await apiClient.get<any>('/surplus-distribution-plans');
    const data = Array.isArray(res)
      ? res
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res?.data?.data)
      ? res.data.data
      : [];
    return data.map((item: any) => {
      const year = Number(item.financial_year ?? item.fiscal_year ?? new Date().getFullYear());
      const totalSurplus = Number(item.total_surplus ?? item.total_net_profit ?? 0);
      const reserveFund = Number(
        item.unallocated_common_fund_amount ?? item.reserve_fund_amount ?? Math.max(0, totalSurplus - Number(item.distributable_surplus ?? 0))
      );
      const distributable = Number(item.distributable_surplus ?? item.member_share_amount ?? 0);
      return {
        id: item.id,
        fiscalYear: year,
        planName: item.plan_code || item.plan_name || item.name || `Kế hoạch phân chia thặng dư năm ${year}`,
        totalNetProfit: totalSurplus,
        reserveFundAmount: reserveFund,
        memberShareAmount: distributable,
        status: item.status || 'DRAFT',
      };
    });
  },

  // Harvest Settlements & Debt Offsets
  async getHarvestSettlements(params?: HarvestSettlementsQuery): Promise<HarvestSettlementRecord[]> {
    const res = await apiClient.get<any>('/harvests/settlements', {
      params: compactParams(params),
    });
    const data = Array.isArray(res.data) ? res.data : res.data?.data || [];
    return data.map((item: any) => ({
      id: item.id,
      settlement_batch_id: item.settlement_batch_id ?? null,
      settlement_date: item.settlement_date || getVietnamDateString(),
      amount: Number(item.amount || 0),
      gross_amount: item.gross_amount !== undefined ? Number(item.gross_amount) : undefined,
      debt_offset: item.debt_offset !== undefined ? Number(item.debt_offset) : undefined,
      service_fee: item.service_fee !== undefined ? Number(item.service_fee) : undefined,
      service_fee_rate: item.service_fee_rate !== undefined ? Number(item.service_fee_rate) : undefined,
      net_payout: item.net_payout !== undefined ? Number(item.net_payout) : undefined,
      fund_channel: item.fund_channel || 'CASH_111',
      payment_method: item.payment_method || 'HARVEST_OFFSET',
      note: item.note || '',
      debt_code: item.debt_code || 'CN-001',
      crop_season_id: item.crop_season_id ?? null,
      season_name: item.season_name ?? null,
      member_id: item.member_id,
      member_name: item.member_name || 'Xã viên HTX',
      bank_name: item.bank_name ?? null,
      bank_account: item.bank_account ?? null,
      voucher_number: item.voucher_number || 'PC-QT-001',
      status: item.status || 'POSTED',
    }));
  },

  async settleSeason(payload: SettleSeasonPayload, idempotencyKey?: string): Promise<SettleSeasonResult> {
    const res = await apiClient.post<any>(
      '/harvests/settle-season',
      payload,
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return res.data?.data || res.data || res;
  },

  async createDebtSettlement(
    debtId: string,
    payload: {
      amount: number;
      payment_method?: string;
      settlement_date?: string;
      note?: string;
      notes?: string;
    },
    idempotencyKey?: string
  ): Promise<any> {
    const backendPayload = {
      amount: Number(payload.amount),
      payment_method: payload.payment_method || 'CASH',
      settlement_date: payload.settlement_date || getVietnamDateString(),
      note: payload.note || payload.notes || 'Thanh toán cấn trừ nợ',
    };
    const res = await apiClient.post<any>(
      `/receivable-payables/${debtId}/settlements`,
      backendPayload,
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return res.data?.data || res.data || res;
  },

  async getDebtAgingSummary(params?: ReceivablePayablesQuery): Promise<{
    total_receivable: number;
    overdue_receivable: number;
    total_payable: number;
    overdue_payable: number;
    net_debt_position: number;
    total_open_debts_count: number;
    aging_breakdown: {
      current: number;
      overdue_1_30: number;
      overdue_31_60: number;
      overdue_61_90: number;
      overdue_90_plus: number;
    };
  }> {
    const res: any = await apiClient.get('/receivable-payables/summary', {
      params: compactParams(params),
    });
    return res.data?.data || res.data || res;
  },

  // Accounting Periods & General Journal (TT 71/2024/TT-BTC)
  async getAccountingPeriods(): Promise<AccountingPeriodRecord[]> {
    const res = await apiClient.get<any>('/accounting-periods');
    const data = Array.isArray(res.data) ? res.data : res.data?.data || [];
    return data;
  },

  async createAccountingPeriod(payload: {
    period_code: string;
    start_date: string;
    end_date: string;
  }): Promise<AccountingPeriodRecord> {
    const res = await apiClient.post<any>('/accounting-periods', payload);
    return res.data?.data || res.data || res;
  },

  async closeAccountingPeriod(id: string, idempotencyKey?: string): Promise<AccountingPeriodRecord> {
    const res = await apiClient.post<any>(
      `/accounting-periods/${id}/close`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return res.data?.data || res.data || res;
  },

  async getPreCloseCheck(id: string): Promise<PreCloseChecklistResult> {
    const res = await apiClient.get<any>(`/accounting-periods/${id}/pre-close-check`);
    return res.data?.data || res.data || res;
  },

  async getPeriodBalances(id: string): Promise<PeriodBalancesResult> {
    const res = await apiClient.get<any>(`/accounting-periods/${id}/balances`);
    return res.data?.data || res.data || res;
  },

  async reopenAccountingPeriod(
    id: string,
    reason: string,
    idempotencyKey?: string
  ): Promise<AccountingPeriodRecord> {
    const res = await apiClient.post<any>(
      `/accounting-periods/${id}/reopen`,
      { reason },
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return res.data?.data || res.data || res;
  },

  async executeYearEndClose(year: number, idempotencyKey?: string): Promise<YearEndCloseResult> {
    const res = await apiClient.post<any>(
      '/accounting-periods/year-end-close',
      { year },
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return res.data?.data || res.data || res;
  },

  async archiveAccountingPeriod(id: string, idempotencyKey?: string): Promise<PeriodArchiveResult> {
    const res = await apiClient.post<any>(
      `/accounting-periods/${id}/archive`,
      {},
      { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
    );
    return res.data?.data || res.data || res;
  },

  async downloadPeriodArchive(id: string, periodCode: string): Promise<void> {
    const res = await apiClient.get(`/accounting-periods/${id}/archive/download`, {
      responseType: 'blob',
    });
    const contentType = typeof res.headers?.['content-type'] === 'string'
      ? res.headers['content-type']
      : 'application/zip';
    const blob = new Blob([res.data], { type: contentType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ho_so_ke_toan_${periodCode}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  async getJournalEntries(params?: JournalQueryParams): Promise<{
    items: JournalEntryRecord[];
    meta: { page: number; per_page: number; total: number; last_page: number };
  }> {
    const res: any = await apiClient.get<any>('/journal-entries', {
      params: { per_page: params?.per_page ?? 20, ...compactParams(params) },
    });
    const items = Array.isArray(res)
      ? res
      : Array.isArray(res?.data)
      ? res.data
      : Array.isArray(res?.data?.data)
      ? res.data.data
      : [];
    const meta = res?.meta || res?.data?.meta || {};
    return {
      items,
      meta: {
        page: Number(meta.page || params?.page || 1),
        per_page: Number(meta.per_page || params?.per_page || 20),
        total: Number(meta.total ?? items.length),
        last_page: Number(meta.last_page || 1),
      },
    };
  },

  async settleSeasonBatch(
    payload: BatchSettleSeasonPayload,
    idempotencyKey?: string
  ): Promise<BatchSettleSeasonResult> {
    const res = await apiClient.post<any>('/harvests/settle-season-batch', payload, {
      headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() },
    });
    return res.data?.data || res.data || res;
  },

  async getCashBookLedger(params?: {
    fund_channel?: 'CASH_111' | 'BANK_112';
    date_from?: string;
    date_to?: string;
    year?: number | '';
    accounting_period_id?: string;
  }): Promise<CashBookLedgerResult> {
    const res = await apiClient.get<any>('/accounting-books/cash-book', {
      params: compactParams(params),
    });
    return res.data?.data || res.data || res;
  },

  async getAccountLedger(params?: {
    account_code?: string;
    member_id?: string;
    date_from?: string;
    date_to?: string;
    year?: number | '';
    accounting_period_id?: string;
  }): Promise<AccountLedgerResult> {
    const res = await apiClient.get<any>('/accounting-books/account-ledger', {
      params: compactParams(params),
    });
    return res.data?.data || res.data || res;
  },

  async getSeasonFinancialSummary(params?: {
    crop_season_id?: string;
  }): Promise<SeasonFinancialSummaryResult> {
    const res = await apiClient.get<any>('/accounting-books/season-financial', {
      params: compactParams(params),
    });
    return res.data?.data || res.data || res;
  },
};
