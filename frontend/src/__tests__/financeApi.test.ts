import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getMock, postMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
}));

vi.mock('@/services/apiClient', () => ({
  apiClient: {
    get: getMock,
    post: postMock,
  },
  createIdempotencyKey: () => 'idem-test-uuid-0001',
}));

import { financeApi } from '@/services/financeApi';

describe('financeApi contracts & idempotency headers', () => {
  beforeEach(() => {
    getMock.mockReset();
    postMock.mockReset();
  });

  it('preserves pagination meta, cash_breakdown, and period_summary when apiClient already unwraps axios response.data', async () => {
    getMock.mockResolvedValueOnce({
      success: true,
      data: [
        {
          id: 'tx-1',
          voucher_number: 'PT-001',
          transaction_type: 'INCOME',
          category: 'BAN_NONG_SAN',
          amount: 12000000,
          transaction_date: '2026-10-01',
          payer_payee: 'Khách A',
          description: 'Thu tiền',
          status: 'POSTED',
          fund_channel: 'BANK_112',
        },
      ],
      meta: {
        page: 2,
        per_page: 20,
        total: 45,
        last_page: 3,
        cash_breakdown: { cash_111: 5000000, bank_112: 12000000, total: 17000000 },
        period_summary: {
          date_from: '2026-10-01',
          date_to: '2026-12-31',
          period_code: 'Q4-2026',
          opening_balance: 5000000,
          period_income: 12000000,
          period_expense: 0,
          net_change: 12000000,
          closing_balance: 17000000,
          cash_111_closing: 5000000,
          bank_112_closing: 12000000,
        },
      },
    });

    const result = await financeApi.getCashTransactionsWithMeta({ page: 2, per_page: 20 });

    expect(result.items).toHaveLength(1);
    expect(result.meta).toEqual({ page: 2, per_page: 20, total: 45, last_page: 3 });
    expect(result.cashBreakdown).toEqual({ cash_111: 5000000, bank_112: 12000000, total: 17000000 });
    expect(result.periodSummary?.closing_balance).toBe(17000000);
  });

  it('preserves pagination meta on getJournalEntries and maps surplus plan backend fields accurately', async () => {
    getMock
      .mockResolvedValueOnce({
        success: true,
        data: [{ id: 'je-1', entry_number: 'JE-01', posting_date: '2026-10-01', source_type: 'CASH_TRANSACTION', source_id: 'tx-1', description: 'Ghi sổ', total_debit: 1000, total_credit: 1000, status: 'POSTED', lines: [] }],
        meta: { page: 1, per_page: 20, total: 35, last_page: 2 },
      })
      .mockResolvedValueOnce({
        success: true,
        data: [
          {
            id: 'sp-1',
            financial_year: 2026,
            plan_code: 'PADP-2026-01',
            total_surplus: 100000000,
            unallocated_common_fund_amount: 10000000,
            distributable_surplus: 90000000,
            status: 'APPROVED',
          },
        ],
      });

    const journals = await financeApi.getJournalEntries({ page: 1, per_page: 20 });
    expect(journals.items).toHaveLength(1);
    expect(journals.meta).toEqual({ page: 1, per_page: 20, total: 35, last_page: 2 });

    const plans = await financeApi.getSurplusPlans();
    expect(plans).toEqual([
      {
        id: 'sp-1',
        fiscalYear: 2026,
        planName: 'PADP-2026-01',
        totalNetProfit: 100000000,
        reserveFundAmount: 10000000,
        memberShareAmount: 90000000,
        status: 'APPROVED',
      },
    ]);
  });

  it('attaches Idempotency-Key header on approving, posting, reversing, closing, and settling', async () => {
    postMock.mockResolvedValue({ data: { id: 'tx-1', status: 'POSTED' } });

    await financeApi.approveCashTransaction('tx-1');
    expect(postMock).toHaveBeenLastCalledWith(
      '/cash-transactions/tx-1/approve',
      {},
      { headers: { 'Idempotency-Key': 'idem-test-uuid-0001' } }
    );

    await financeApi.postCashTransaction('tx-1');
    expect(postMock).toHaveBeenLastCalledWith(
      '/cash-transactions/tx-1/post',
      {},
      { headers: { 'Idempotency-Key': 'idem-test-uuid-0001' } }
    );

    await financeApi.reverseCashTransaction('tx-1', 'Ghi nhầm');
    expect(postMock).toHaveBeenLastCalledWith(
      '/cash-transactions/tx-1/reverse',
      { reason: 'Ghi nhầm' },
      { headers: { 'Idempotency-Key': 'idem-test-uuid-0001' } }
    );

    await financeApi.settleSeason({ season_id: 's-1', member_id: 'm-1' });
    expect(postMock).toHaveBeenLastCalledWith(
      '/harvests/settle-season',
      { season_id: 's-1', member_id: 'm-1' },
      { headers: { 'Idempotency-Key': 'idem-test-uuid-0001' } }
    );

    await financeApi.closeAccountingPeriod('p-1');
    expect(postMock).toHaveBeenLastCalledWith(
      '/accounting-periods/p-1/close',
      {},
      { headers: { 'Idempotency-Key': 'idem-test-uuid-0001' } }
    );
  });
});
