import { useState, useEffect, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  auditApi,
  AuditListParams,
  AuditLogItem,
  HashChainVerificationResult,
} from '@/services/auditApi';
import { addDaysVietnamDateString, getVietnamDateString } from '@/utils/formatters';

export type AuditQuickPreset =
  | 'ALL'
  | 'SECURITY'
  | 'CRITICAL'
  | 'OCOP'
  | 'AGRICULTURE'
  | 'FINANCE_INVENTORY'
  | 'COOPERATIVE';

export interface AuditFilterState {
  search: string;
  module: string;
  severity: string;
  entityType: string;
  actorId: string;
  requestId: string;
  dateFrom: string;
  dateTo: string;
  page: number;
  pageSize: number;
}

const DEFAULT_FILTERS: AuditFilterState = {
  search: '',
  module: 'ALL',
  severity: 'ALL',
  entityType: 'ALL',
  actorId: 'ALL',
  requestId: '',
  dateFrom: '',
  dateTo: '',
  page: 1,
  pageSize: 20,
};

export function useAuditLogsData() {
  const [filters, setFilters] = useState<AuditFilterState>(DEFAULT_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [verifyResult, setVerifyResult] = useState<HashChainVerificationResult | null>(null);
  const [isVerifyingChain, setIsVerifyingChain] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(filters.search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [filters.search]);

  const queryParams = useMemo<AuditListParams>(
    () => ({
      page: filters.page,
      per_page: filters.pageSize,
      search: debouncedSearch || undefined,
      module: filters.module !== 'ALL' ? filters.module : undefined,
      severity: filters.severity !== 'ALL' ? filters.severity : undefined,
      entity_type: filters.entityType !== 'ALL' ? filters.entityType : undefined,
      actor_id: filters.actorId !== 'ALL' ? filters.actorId : undefined,
      request_id: filters.requestId || undefined,
      date_from: filters.dateFrom || undefined,
      date_to: filters.dateTo || undefined,
    }),
    [
      filters.page,
      filters.pageSize,
      debouncedSearch,
      filters.module,
      filters.severity,
      filters.entityType,
      filters.actorId,
      filters.requestId,
      filters.dateFrom,
      filters.dateTo,
    ]
  );

  const logsQuery = useQuery({
    queryKey: ['auditLogsPage', queryParams],
    queryFn: () => auditApi.getAuditLogsPage(queryParams),
    retry: (failureCount, error: any) => {
      const status = error?.response?.status;
      if (status === 401 || status === 403 || status === 404) return false;
      return failureCount < 1;
    },
  });

  const summaryQuery = useQuery({
    queryKey: ['auditSummary', filters.dateFrom, filters.dateTo],
    queryFn: () =>
      auditApi.getAuditSummary({
        date_from: filters.dateFrom || undefined,
        date_to: filters.dateTo || undefined,
      }),
    retry: (failureCount, error: any) => {
      const status = error?.response?.status;
      if (status === 401 || status === 403) return false;
      return failureCount < 1;
    },
  });

  const updateFilter = useCallback(
    <K extends keyof AuditFilterState>(key: K, value: AuditFilterState[K]) => {
      setFilters((prev) => ({
        ...prev,
        [key]: value,
        page: key === 'page' ? (value as number) : 1,
      }));
    },
    []
  );

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
    setDebouncedSearch('');
  }, []);

  const applyQuickPreset = useCallback((preset: AuditQuickPreset) => {
    setFilters((prev) => {
      const base: AuditFilterState = {
        ...prev,
        module: 'ALL',
        severity: 'ALL',
        entityType: 'ALL',
        requestId: '',
        page: 1,
      };
      switch (preset) {
        case 'SECURITY':
          return { ...base, severity: 'SECURITY' };
        case 'CRITICAL':
          return { ...base, severity: 'CRITICAL' };
        case 'OCOP':
          return { ...base, module: 'Ocop' };
        case 'AGRICULTURE':
          return { ...base, module: 'Agriculture' };
        case 'FINANCE_INVENTORY':
          return { ...base, module: 'Finance' };
        case 'COOPERATIVE':
          return { ...base, module: 'Cooperative' };
        default:
          return base;
      }
    });
  }, []);

  const applyDateRangePreset = useCallback((days: 0 | 7 | 30 | 'ALL') => {
    if (days === 'ALL') {
      setFilters((prev) => ({ ...prev, dateFrom: '', dateTo: '', page: 1 }));
      return;
    }
    const today = getVietnamDateString();
    const from = days === 0 ? today : addDaysVietnamDateString(-days);
    setFilters((prev) => ({ ...prev, dateFrom: from, dateTo: today, page: 1 }));
  }, []);

  const filterByRequestId = useCallback((requestId: string) => {
    setFilters((prev) => ({
      ...DEFAULT_FILTERS,
      pageSize: prev.pageSize,
      requestId,
      page: 1,
    }));
  }, []);

  const runHashChainVerification = useCallback(async () => {
    try {
      setIsVerifyingChain(true);
      setVerifyError(null);
      const res = await auditApi.verifyHashChain();
      setVerifyResult(res);
      return res;
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể thực hiện kiểm định chuỗi băm SHA-256';
      setVerifyError(msg);
      throw err;
    } finally {
      setIsVerifyingChain(false);
    }
  }, []);

  /**
   * Fetch all matching records across pages (capped safely at 500 rows) for audit extract PDF/Excel/Print.
   */
  const fetchAllFilteredForExtract = useCallback(async (maxRows = 500): Promise<AuditLogItem[]> => {
    const pageSize = 100;
    const collected: AuditLogItem[] = [];
    let currentPage = 1;
    let lastPage = 1;

    while (currentPage <= lastPage && collected.length < maxRows) {
      const resp = await auditApi.getAuditLogsPage({
        ...queryParams,
        page: currentPage,
        per_page: pageSize,
      });
      collected.push(...resp.items);
      lastPage = resp.pagination.last_page;
      if (resp.items.length === 0) break;
      currentPage += 1;
    }

    return collected.slice(0, maxRows);
  }, [queryParams]);

  const hasActiveFilters = Boolean(
    filters.search.trim() ||
      filters.module !== 'ALL' ||
      filters.severity !== 'ALL' ||
      filters.entityType !== 'ALL' ||
      filters.actorId !== 'ALL' ||
      filters.requestId ||
      filters.dateFrom ||
      filters.dateTo
  );

  const activePreset = useMemo<AuditQuickPreset>(() => {
    if (filters.requestId || filters.entityType !== 'ALL' || filters.actorId !== 'ALL') {
      return 'ALL';
    }
    if (filters.severity === 'SECURITY' && filters.module === 'ALL') return 'SECURITY';
    if (filters.severity === 'CRITICAL' && filters.module === 'ALL') return 'CRITICAL';
    if (filters.module === 'Ocop' && filters.severity === 'ALL') return 'OCOP';
    if (filters.module === 'Agriculture' && filters.severity === 'ALL') return 'AGRICULTURE';
    if (filters.module === 'Finance' && filters.severity === 'ALL') return 'FINANCE_INVENTORY';
    if (filters.module === 'Cooperative' && filters.severity === 'ALL') return 'COOPERATIVE';
    return 'ALL';
  }, [filters]);

  return {
    filters,
    queryParams,
    hasActiveFilters,
    activePreset,
    logs: logsQuery.data?.items ?? [],
    pagination: logsQuery.data?.pagination ?? {
      current_page: filters.page,
      per_page: filters.pageSize,
      total: 0,
      last_page: 1,
    },
    isLoadingLogs: logsQuery.isLoading,
    isFetchingLogs: logsQuery.isFetching,
    logsError: logsQuery.error as any,
    refetchLogs: logsQuery.refetch,
    summary: summaryQuery.data ?? null,
    isLoadingSummary: summaryQuery.isLoading,
    refetchSummary: summaryQuery.refetch,
    verifyResult,
    isVerifyingChain,
    verifyError,
    runHashChainVerification,
    updateFilter,
    resetFilters,
    applyQuickPreset,
    applyDateRangePreset,
    filterByRequestId,
    fetchAllFilteredForExtract,
  };
}
