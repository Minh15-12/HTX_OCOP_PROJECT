import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
}));

vi.mock('@/services/apiClient', () => ({
  apiClient: {
    get: getMock,
  },
}));

import { auditApi, mapApiAuditLogToFrontend } from '@/services/auditApi';
import {
  extractStateTransitionSummary,
  getActionLabel,
  getEntityDeepLink,
  getEntityTypeLabel,
} from '@/features/system/utils/auditDictionaries';

describe('Audit Command Center API & dictionaries', () => {
  beforeEach(() => {
    getMock.mockReset();
  });

  it('maps real actor, roles, prev_hash, current_hash, severity, module, and request_id without mock fallback', () => {
    const mapped = mapApiAuditLogToFrontend({
      id: 'ev-101',
      action: 'SECURITY_ALERT_TENANT_TAMPERING',
      entity_type: 'User',
      entity_id: 'usr-1',
      module: 'Identity',
      severity: 'SECURITY',
      is_critical: false,
      actor_id: 'usr-1',
      actor: {
        id: 'usr-1',
        full_name: 'Vũ Thị Thanh Tra',
        username: 'kiemsoat01',
        roles: [{ code: 'HTX_SUPERVISOR', name: 'Ban Kiểm soát' }],
      },
      ip_address: '10.0.0.5',
      request_id: 'req-xyz-999',
      prev_hash: '0'.repeat(64),
      current_hash: 'a'.repeat(64),
      created_at: '2026-12-20T09:15:00+07:00',
    });

    expect(mapped.userName).toBe('Vũ Thị Thanh Tra');
    expect(mapped.actorUsername).toBe('kiemsoat01');
    expect(mapped.actorRoles[0].code).toBe('HTX_SUPERVISOR');
    expect(mapped.severity).toBe('SECURITY');
    expect(mapped.module).toBe('Identity');
    expect(mapped.prevHash).toBe('0'.repeat(64));
    expect(mapped.hashSha256).toBe('a'.repeat(64));
    expect(mapped.requestId).toBe('req-xyz-999');
    expect(mapped.ipAddress).toBe('10.0.0.5');
  });

  it('labels automated system events truthfully when actor_id is null', () => {
    const mapped = mapApiAuditLogToFrontend({
      id: 'ev-sys',
      action: 'ACCOUNTING_PERIOD_CLOSED',
      entity_type: 'AccountingPeriod',
      entity_id: 'per-1',
      actor_id: null,
      current_hash: '',
      created_at: '2026-12-20T09:20:00Z',
    });

    expect(mapped.userName).toBe('Hệ thống tự động');
    expect(mapped.hashSha256).toBe('');
  });

  it('passes server-side filters and unwraps pagination metadata in getAuditLogsPage', async () => {
    getMock.mockResolvedValueOnce({
      data: [
        {
          id: 'ev-1',
          action: 'CASH_TRANSACTION_POSTED',
          entity_type: 'CashTransaction',
          entity_id: 'cash-1',
          severity: 'CRITICAL',
          module: 'Finance',
          current_hash: 'b'.repeat(64),
          created_at: '2026-12-20T10:00:00Z',
        },
      ],
      meta: {
        pagination: {
          current_page: 2,
          per_page: 20,
          total: 85,
          last_page: 5,
        },
      },
    });

    const pageRes = await auditApi.getAuditLogsPage({
      page: 2,
      per_page: 20,
      severity: 'CRITICAL',
      module: 'ALL',
      search: 'CASH',
    });

    expect(getMock).toHaveBeenCalledWith('/audit-logs', {
      params: {
        page: 2,
        per_page: 20,
        severity: 'CRITICAL',
        search: 'CASH',
      },
    });
    expect(pageRes.pagination.total).toBe(85);
    expect(pageRes.pagination.last_page).toBe(5);
    expect(pageRes.items).toHaveLength(1);
    expect(pageRes.items[0].severity).toBe('CRITICAL');
  });

  it('provides Vietnamese domain labels, deep links, and state transition summaries', () => {
    expect(getEntityTypeLabel('FarmingLogAmendment')).toBe('Bút toán đính chính nhật ký');
    expect(getActionLabel('SECURITY_ALERT_TENANT_TAMPERING')).toContain('đa HTX');
    expect(getEntityDeepLink('OcopApplication', 'app-123')).toBe('/ocop/dossiers/app-123');
    expect(
      extractStateTransitionSummary({ status: 'DRAFT' }, { status: 'SUBMITTED' })
    ).toEqual({ from: 'DRAFT', to: 'SUBMITTED' });
  });
});
