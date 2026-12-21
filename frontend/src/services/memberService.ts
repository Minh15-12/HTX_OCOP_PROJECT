import { Member, CapitalTransaction, SurplusDistributionPlan, SurplusDistributionItem } from '@/types/memberTypes';
import { apiClient } from './apiClient';
import {
  getStoredMembers,
  saveMembersToStorage,
  addMemberToStorage,
  updateMemberInStorage,
  deduplicateMembers,
  getStoredCapitalTransactions,
  saveCapitalTransactionsToStorage,
} from './dbStorage';
import { numberToVietnameseWords, getVietnamDateString } from '@/utils/formatters';

export const mockMembersList: Member[] = [];

export const mockCapitalTransactions: CapitalTransaction[] = [];

export const mockSurplusPlan: SurplusDistributionPlan = {
  id: '',
  fiscal_year: new Date().getFullYear(),
  plan_name: '',
  internal_service_surplus: 0,
  external_service_surplus: 0,
  total_net_profit: 0,
  unallocated_common_fund_rate: 0,
  unallocated_common_fund_amount: 0,
  reserve_fund_rate: 0,
  reserve_fund_amount: 0,
  patronage_rebate_rate: 0,
  member_share_rate: 0,
  member_share_amount: 0,
  welfare_fund_rate: 0,
  welfare_fund_amount: 0,
  planned_payout_date: '',
  resolution_number: '',
  notes: '',
  status: 'DRAFT',
};

export const mockSurplusItems: SurplusDistributionItem[] = [];

// Helper function to map API Response resource to Member frontend interface
export const mapApiMemberToFrontend = (item: any): Member => {
  const info = item.identity_information || {};

  const committed = typeof item.committed_capital === 'number'
    ? item.committed_capital
    : (info.committed_capital !== undefined ? Number(info.committed_capital) : 0);

  const contributed = typeof item.contributed_capital === 'number' && item.contributed_capital > 0
    ? item.contributed_capital
    : (info.contributed_capital !== undefined && Number(info.contributed_capital) > 0 ? Number(info.contributed_capital) : 0);

  const remaining = Math.max(0, committed - contributed);
  const status = contributed >= committed && committed > 0 ? 'DU_VON' : 'CHUA_DU';

  const memberTypeMapped = item.member_type === 'OFFICIAL' || item.member_type === 'CHINH_THUC'
    ? 'CHINH_THUC'
    : 'LIEN_KET';

  return {
    id: String(item.id),
    cooperative_id: item.cooperative_id || '',
    member_code: item.member_code,
    full_name: info.full_name || 'Xã viên ' + item.member_code,
    gender: info.gender || 'Nam',
    dob: info.dob || '',
    cccd: info.citizen_id || info.cccd || '',
    cccd_issue_date: info.cccd_issue_date || '',
    cccd_issue_place: info.cccd_issue_place || '',
    education_level: info.education_level || '',
    occupation: info.occupation || '',
    province: info.province || '',
    district: info.district || '',
    ward: info.ward || '',
    detail_address: info.detail_address || '',
    address: info.address || `${info.detail_address || ''}, ${info.ward || ''}, ${info.district || ''}, ${info.province || ''}`,
    phone: info.phone_number || info.phone || '',
    email: info.email || '',
    zalo: info.zalo || '',
    facebook: info.facebook || '',
    capital_form: info.capital_form || 'TIEN_MAT',
    contribution_date: item.admission_date || '',
    contribution_method: 'Góp một lần',
    member_type: memberTypeMapped,
    is_foreign_investor: item.is_foreign_investor || false,
    committed_capital: committed,
    contributed_capital: contributed,
    remaining_capital: remaining,
    total_capital_contributed: contributed,
    capital_in_words: item.capital_in_words || `${numberToVietnameseWords(committed)}`,
    total_shares_held: Math.floor(contributed / 100000),
    ownership_percentage: item.ownership_percentage,
    capital_status: status,
    profit_share_rate: item.ownership_percentage || 0,
    payout_method: info.payout_method || 'BANK_TRANSFER',
    bank_account: info.bank_account || '',
    bank_name: info.bank_name || '',
    account_holder: info.account_holder || info.full_name || '',
    notes: info.notes || '',
    status: item.status || 'ACTIVE',
    join_date: item.admission_date || '',
    current_debt: Number(item.current_debt || 0),
    pending_harvests_count: Number(item.pending_harvests_count ?? 0),
    unreturned_tools_count: Number(item.unreturned_tools_count ?? 0),
    credit_limit: item.credit_limit !== undefined ? Number(item.credit_limit) : undefined,
    annual_product_output_kg: item.annual_product_output_kg || 0,
  };
};

export const getMembersFromApi = async (filters?: { search?: string; status?: string; member_type?: string; per_page?: number }): Promise<Member[]> => {
  try {
    const params = { per_page: 100, ...filters };
    const res: any = await apiClient.get('/members', { params });
    const rawList = Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : null);
    if (rawList !== null) {
      const apiMembers = rawList.map(mapApiMemberToFrontend);
      const deduplicated = deduplicateMembers(apiMembers);
      saveMembersToStorage(deduplicated);
      return deduplicated;
    }
  } catch (error) {
    console.warn('Backend API connection warning, using local DB store:', error);
  }

  const stored = getStoredMembers();
  return stored || [];
};

export const createMemberApi = async (memberData: Partial<Member>): Promise<Member> => {
  let createdMember: Member | null = null;
  const normalizedMemberType =
    memberData.member_type === 'LIEN_KET' || memberData.member_type === 'ASSOCIATED'
      ? 'ASSOCIATED'
      : 'OFFICIAL';

  const payload = {
    member_code: memberData.member_code,
    member_type: normalizedMemberType,
    admission_date: memberData.join_date || getVietnamDateString(),
    committed_capital: Number(memberData.committed_capital ?? 0),
    credit_limit: Number((memberData as any).credit_limit ?? 0),
    identity_information: {
      full_name: memberData.full_name,
      gender: memberData.gender,
      dob: memberData.dob,
      citizen_id: memberData.cccd,
      cccd_issue_date: memberData.cccd_issue_date,
      cccd_issue_place: memberData.cccd_issue_place,
      education_level: (memberData as any).education_level,
      occupation: (memberData as any).occupation,
      phone_number: memberData.phone,
      email: memberData.email,
      province: memberData.province,
      district: memberData.district,
      ward: memberData.ward,
      detail_address: memberData.detail_address,
      address: memberData.address,
      bank_name: memberData.bank_name,
      bank_account: memberData.bank_account,
      account_holder: memberData.account_holder,
      committed_capital: Number(memberData.committed_capital ?? 0),
      contributed_capital: Number(memberData.contributed_capital ?? 0),
    },
  };

  try {
    const res: any = await apiClient.post('/members', payload);
    if (res && res.data) {
      createdMember = mapApiMemberToFrontend(res.data);
    }
  } catch (error) {
    console.error('API create member failed:', error);
    throw error;
  }

  if (!createdMember) {
    throw new Error('Không thể tạo xã viên: Dữ liệu phản hồi từ máy chủ không hợp lệ');
  }

  // SAVE PERMANENTLY TO LOCAL DB STORAGE
  addMemberToStorage(createdMember);
  return createdMember;
};

export const updateMemberApi = async (id: string, memberData: Partial<Member>): Promise<Member> => {
  const payload = {
    member_type: memberData.member_type,
    admission_date: memberData.join_date,
    committed_capital: memberData.committed_capital,
    credit_limit: (memberData as any).credit_limit,
    identity_information: {
      full_name: memberData.full_name,
      gender: memberData.gender,
      dob: memberData.dob,
      citizen_id: memberData.cccd,
      cccd_issue_date: memberData.cccd_issue_date,
      cccd_issue_place: memberData.cccd_issue_place,
      phone_number: memberData.phone,
      email: memberData.email,
      province: memberData.province,
      district: memberData.district,
      ward: memberData.ward,
      detail_address: memberData.detail_address,
      address: memberData.address,
      bank_name: memberData.bank_name,
      bank_account: memberData.bank_account,
      account_holder: memberData.account_holder,
    },
  };
  const res: any = await apiClient.patch(`/members/${id}`, payload);
  const updatedMember = mapApiMemberToFrontend(res.data);

  const stored = getStoredMembers();
  if (stored) {
    const nextList = stored.map((m) =>
      m.id === id ? { ...m, ...memberData, ...updatedMember } : m
    );
    saveMembersToStorage(nextList);
    const target = nextList.find((m) => m.id === id);
    if (target) return target;
  }

  return updatedMember || (memberData as Member);
};

export const deleteMemberApi = async (id: string): Promise<boolean> => {
  await apiClient.delete(`/members/${id}`);
  const stored = getStoredMembers();
  if (stored) {
    const nextList = stored.filter((m) => m.id !== id);
    saveMembersToStorage(nextList);
  }
  return true;
};

export const approveMemberApi = async (id: string): Promise<boolean> => {
  await apiClient.post(`/members/${id}/approve`);
  const stored = getStoredMembers();
  if (stored) {
    const updated = stored.map(m => (m.id === id ? { ...m, status: 'ACTIVE' as const } : m));
    saveMembersToStorage(updated);
  }
  return true;
};

export const transitionMemberStatusApi = async (id: string, targetStatus: string, reason?: string): Promise<boolean> => {
  await apiClient.post(`/members/${id}/status-transitions`, { target_status: targetStatus, reason });
  const stored = getStoredMembers();
  if (stored) {
    const updated = stored.map(m => (m.id === id ? { ...m, status: targetStatus as any } : m));
    saveMembersToStorage(updated);
  }
  return true;
};

export interface SuggestedCreditLimitResponse {
  member_id: string;
  member_code: string;
  current_credit_limit: number;
  total_area_ha: number;
  plot_area_ha: number;
  contributed_land_ha: number;
  rate_per_ha: number;
  suggested_credit_limit: number;
  can_override: boolean;
}

export const getSuggestedCreditLimitApi = async (memberId: string): Promise<SuggestedCreditLimitResponse> => {
  try {
    const res: any = await apiClient.get(`/members/${memberId}/suggested-credit-limit`);
    return res.data?.data || res.data;
  } catch (err) {
    // Không trả số liệu giả khi API lỗi (R-SYS-006): để UI hiển thị lỗi trung thực
    throw err;
  }
};


export const getCapitalSummaryApi = async (): Promise<any> => {
  try {
    const res: any = await apiClient.get('/capital-contributions/summary');
    return res.data || res;
  } catch (error) {
    console.warn('API capital summary notice:', error);
    return null;
  }
};

export const getCapitalContributionsApi = async (filters?: any): Promise<CapitalTransaction[]> => {
  try {
    const res: any = await apiClient.get('/capital-contributions', { params: { per_page: 100, ...filters } });
    const rawItems = res?.data;
    if (Array.isArray(rawItems)) {
      const mapped = rawItems.map((item: any) => {
        const methodMap: Record<string, 'CASH' | 'BANK_TRANSFER' | 'LAND' | 'ASSET'> = {
          TIEN_MAT: 'CASH',
          CHUYEN_KHOAN: 'BANK_TRANSFER',
          LAND: 'LAND',
          QUYEN_SU_DUNG_DAT: 'LAND',
          HIEN_VAT: 'ASSET',
          ASSET: 'ASSET',
        };

        const paymentMethod = methodMap[item.contribution_type] || 'CASH';
        const statusMap: Record<string, 'APPROVED' | 'PENDING' | 'REJECTED'> = {
          PAID: 'APPROVED',
          APPROVED: 'APPROVED',
          COMPLETED: 'APPROVED',
          PENDING: 'PENDING',
          REJECTED: 'REJECTED',
        };
        const status = statusMap[item.status] || 'APPROVED';

        return {
          id: item.id,
          member_id: item.member_id,
          member_code: item.member?.member_code || '',
          member_name: item.member?.full_name || '',
          transaction_code: item.certificate_code || `PT${item.id?.substring(0, 6) || '000001'}`,
          amount: Number(item.amount || 0),
          share_quantity: Math.floor(Number(item.amount || 0) / 100000),
          contribution_date: item.transaction_date || item.created_at?.split('T')[0] || '',
          payment_method: paymentMethod,
          receipt_number: item.certificate_code || `PT${item.id?.substring(0, 6) || '000001'}`,
          content: item.value_description || 'Góp vốn điều lệ HTX',
          notes: item.value_description || '',
          status,
          recorded_by: 'Kế toán HTX',
          recorded_date: item.transaction_date || item.created_at?.split('T')[0] || '',
          certificate_code: item.certificate_code,
          land_details: item.land_contribution ? {
            id: item.land_contribution.id,
            land_certificate_no: item.land_contribution.land_certificate_no,
            plot_number: String(item.land_contribution.plot_number || ''),
            map_sheet_number: String(item.land_contribution.map_sheet_number || ''),
            land_area_sqm: Number(item.land_contribution.land_area_sqm || 0),
            land_use_type: item.land_contribution.land_use_type || 'Đất nông nghiệp',
            appraised_unit_price: Number(item.land_contribution.appraised_unit_price || 0),
            total_land_value: Number(item.land_contribution.total_land_value || 0),
            cadastral_status: item.land_contribution.cadastral_status || 'REGISTERED_CHANGE',
          } : undefined,
        };
      });
      saveCapitalTransactionsToStorage(mapped);
      return mapped;
    }
  } catch (error) {
    console.warn('API capital contributions notice:', error);
  }

  const stored = getStoredCapitalTransactions();
  return stored || [];
};

export const createCapitalContributionApi = async (memberId: string, data: any): Promise<CapitalTransaction | null> => {
  try {
    const payload = {
      contribution_type: data.form || data.contribution_type || 'TIEN_MAT',
      amount: Number(data.amount),
      transaction_date: data.date || data.contribution_date || getVietnamDateString(),
      value_description: data.notes || data.content || '',
      land_certificate_no: data.land_certificate_no,
      plot_number: data.plot_number,
      map_sheet_number: data.map_sheet_number,
      land_area_sqm: data.land_area_sqm,
      land_use_type: data.land_use_type,
      appraised_unit_price: data.appraised_unit_price,
      cadastral_status: data.cadastral_status,
    };
    const res: any = await apiClient.post(`/members/${memberId}/capital-contributions`, payload);
    const item = res?.data;
    if (item) {
      const methodMap: Record<string, 'CASH' | 'BANK_TRANSFER' | 'LAND' | 'ASSET'> = {
        TIEN_MAT: 'CASH',
        CHUYEN_KHOAN: 'BANK_TRANSFER',
        LAND: 'LAND',
        QUYEN_SU_DUNG_DAT: 'LAND',
        HIEN_VAT: 'ASSET',
        ASSET: 'ASSET',
      };
      const createdTx: CapitalTransaction = {
        id: item.id,
        member_id: item.member_id,
        member_code: item.member?.member_code || data.member_code || '',
        member_name: item.member?.full_name || data.member_name || '',
        transaction_code: item.certificate_code || `PT${item.id?.substring(0, 6) || '000001'}`,
        amount: Number(item.amount),
        share_quantity: Math.floor(Number(item.amount) / 100000),
        contribution_date: item.transaction_date || payload.transaction_date,
        payment_method: methodMap[item.contribution_type] || 'CASH',
        receipt_number: item.certificate_code || `PT${item.id?.substring(0, 6) || '000001'}`,
        content: item.value_description || 'Góp vốn điều lệ',
        notes: item.value_description || '',
        status: item.status === 'PENDING' ? 'PENDING' : 'APPROVED',
        certificate_code: item.certificate_code,
        land_details: item.land_contribution ? {
          id: item.land_contribution.id,
          land_certificate_no: item.land_contribution.land_certificate_no,
          plot_number: String(item.land_contribution.plot_number || ''),
          map_sheet_number: String(item.land_contribution.map_sheet_number || ''),
          land_area_sqm: Number(item.land_contribution.land_area_sqm || 0),
          land_use_type: item.land_contribution.land_use_type || 'Đất nông nghiệp',
          appraised_unit_price: Number(item.land_contribution.appraised_unit_price || 0),
          total_land_value: Number(item.land_contribution.total_land_value || 0),
          cadastral_status: item.land_contribution.cadastral_status || 'REGISTERED_CHANGE',
        } : undefined,
      };

      const stored = getStoredCapitalTransactions() || [];
      saveCapitalTransactionsToStorage([createdTx, ...stored]);
      return createdTx;
    }
  } catch (error) {
    console.error('API create capital contribution failed:', error);
    throw error;
  }
  return null;
};

/** API Client methods for Surplus Distribution Plans (Modules\Finance) */
export const fetchSurplusPlansApi = async (params?: any) => {
  try {
    const response: any = await apiClient.get('/surplus-distribution-plans', { params });
    // Normalize: If response is already the data array or object
    if (Array.isArray(response)) {
      return { data: response };
    }
    if (response?.data && Array.isArray(response.data)) {
      return response;
    }
    if (Array.isArray(response?.data?.data)) {
      return { data: response.data.data };
    }
    return { data: response?.data || [] };
  } catch (error) {
    console.error('API fetchSurplusPlans failed:', error);
    return { data: [] };
  }
};

export const fetchSurplusPlanByIdApi = async (id: string) => {
  try {
    const response: any = await apiClient.get(`/surplus-distribution-plans/${id}`);
    return response?.data || response;
  } catch (error) {
    console.error(`API fetchSurplusPlanById failed for ${id}:`, error);
    throw error;
  }
};

export interface SurplusCategoryBreakdown {
  category: string;
  label: string;
  count: number;
  total: number;
  vouchers: {
    id: string;
    voucher_number: string;
    transaction_date?: string;
    transaction_type: string;
    category: string;
    amount: number;
    description?: string;
    status: string;
  }[];
}

export interface SurplusReconciliationPreview {
  financial_year: number;
  cooperative_id?: string | null;
  operating_income_total: number;
  operating_expense_total: number;
  net_operating_surplus: number;
  debt_collection_total: number;
  debt_payment_total: number;
  net_debt_cashflow: number;
  raw_computed_surplus: number;
  system_computed_surplus: number;
  recommended_reserve_rate: number;
  min_service_usage_weight?: number;
  min_reserve_fund_rate?: number;
  recommended_reserve_amount: number;
  recommended_distributable_surplus: number;
  current_cash_balance: number;
  cash_balance_breakdown?: {
    cash_111: number;
    bank_112: number;
    total: number;
  };
  ledger_reconciliation?: {
    has_ledger_entries: boolean;
    accounting_mode: string;
    internal_revenue: number;
    internal_expense: number;
    internal_surplus: number;
    external_revenue: number;
    external_expense: number;
    external_surplus: number;
    corporate_tax_rate: number;
    estimated_corporate_tax: number;
    ledger_net_surplus_before_tax: number;
    ledger_net_surplus_after_tax: number;
    undistributed_surplus_421_balance: number;
  };
  member_open_receivables_total?: number;
  member_open_receivables_count?: number;
  excluded_capital_total: number;
  excluded_surplus_payout_total: number;
  open_receivables_year: number;
  open_payables_year: number;
  unposted_count: number;
  unposted_income_total: number;
  unposted_expense_total: number;
  operating_income_breakdown: SurplusCategoryBreakdown[];
  operating_expense_breakdown: SurplusCategoryBreakdown[];
  debt_items: any[];
  excluded_items: any[];
  unposted_vouchers: any[];
  generated_at: string;
}

export const fetchSurplusPreviewApi = async (financialYear: number): Promise<SurplusReconciliationPreview> => {
  const response: any = await apiClient.get('/surplus-distribution-plans/preview', {
    params: { financial_year: financialYear },
  });
  return response?.data || response;
};

export interface SurplusPlanPayload {
  financial_year: number;
  total_surplus: number;
  distributable_surplus: number;
  capital_weight?: number;
  service_usage_weight?: number;
  custom_plan_code?: string;
  is_manual_override?: boolean;
  adjustment_reason?: string;
  reserve_fund_rate?: number;
  development_fund_rate?: number;
  welfare_fund_rate?: number;
  internal_service_surplus?: number;
  external_service_surplus?: number;
  corporate_tax_amount?: number;
  accounting_basis?: 'CASH_FLOW' | 'DOUBLE_ENTRY_LEDGER';
  auto_deduct_overdue_debt?: boolean;
  resolution_number?: string;
  resolution_date?: string;
}

export const createSurplusPlanApi = async (payload: SurplusPlanPayload) => {
  const response: any = await apiClient.post('/surplus-distribution-plans', payload);
  return response;
};

export const updateSurplusPlanApi = async (id: string, payload: SurplusPlanPayload) => {
  const response: any = await apiClient.put(`/surplus-distribution-plans/${id}`, payload);
  return response;
};

export const recalculateSurplusPlanApi = async (id: string) => {
  const response: any = await apiClient.post(`/surplus-distribution-plans/${id}/recalculate`);
  return response;
};

export const submitSurplusPlanApi = async (id: string) => {
  const response: any = await apiClient.post(`/surplus-distribution-plans/${id}/submit`);
  return response;
};

export const rejectSurplusPlanApi = async (id: string, reason: string) => {
  const response: any = await apiClient.post(`/surplus-distribution-plans/${id}/reject`, { reason });
  return response;
};

export const cancelSurplusPlanApi = async (id: string, reason: string) => {
  const response: any = await apiClient.post(`/surplus-distribution-plans/${id}/cancel`, { reason });
  return response;
};

export const approveSurplusPlanApi = async (id: string, idempotencyKey?: string) => {
  const { createIdempotencyKey } = await import('./apiClient');
  const response: any = await apiClient.post(
    `/surplus-distribution-plans/${id}/approve`,
    {},
    { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
  );
  return response;
};

export const executeSurplusPlanApi = async (
  id: string,
  options?: {
    reinvest_as_capital?: boolean;
    reinvest_member_ids?: string[];
    fund_channel?: 'CASH_111' | 'BANK_112';
    auto_deduct_overdue_debt?: boolean;
    notes?: string;
  },
  idempotencyKey?: string
) => {
  const { createIdempotencyKey } = await import('./apiClient');
  const response: any = await apiClient.post(
    `/surplus-distribution-plans/${id}/execute`,
    options || {},
    { headers: { 'Idempotency-Key': idempotencyKey || createIdempotencyKey() } }
  );
  return response;
};

export const uploadSurplusResolutionApi = async (
  id: string,
  file: File,
  resolutionNumber?: string,
  resolutionDate?: string
) => {
  const formData = new FormData();
  formData.append('file', file);
  if (resolutionNumber) formData.append('resolution_number', resolutionNumber);
  if (resolutionDate) formData.append('resolution_date', resolutionDate);

  const response: any = await apiClient.post(
    `/surplus-distribution-plans/${id}/resolution-document`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } }
  );
  return response;
};

export const downloadSurplusResolutionApi = async (id: string): Promise<Blob> => {
  const response: any = await apiClient.get(`/surplus-distribution-plans/${id}/resolution-document`, {
    responseType: 'blob',
  });
  return response instanceof Blob ? response : new Blob([response]);
};

export interface MySurplusAllocationRecord {
  id: string;
  plan_id: string;
  plan_code: string;
  financial_year: number;
  plan_status: string;
  resolution_number?: string | null;
  resolution_date?: string | null;
  cooperative_name?: string | null;
  service_usage_weight: number;
  capital_weight: number;
  executed_at?: string | null;
  member_id: string;
  member_code: string;
  member_name: string;
  member_type: string;
  capital_contribution_snapshot: number;
  service_usage_snapshot: number;
  service_usage_produce_kg: number;
  capital_share_amount: number;
  service_share_amount: number;
  total_allocated_amount: number;
  debt_deduction: number;
  net_payout_amount: number;
  reinvest_as_capital: boolean;
  payout_channel?: string | null;
  payout_voucher_number?: string | null;
  reinvest_certificate_code?: string | null;
}

export const fetchMySurplusAllocationsApi = async (): Promise<MySurplusAllocationRecord[]> => {
  const response: any = await apiClient.get('/surplus-distribution-plans/my-allocations');
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  return [];
};
