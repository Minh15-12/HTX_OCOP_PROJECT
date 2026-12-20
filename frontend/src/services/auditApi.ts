import { apiClient } from './apiClient';

export type AuditSeverity = 'SECURITY' | 'CRITICAL' | 'WARNING' | 'INFO';

export interface AuditActorRole {
  code: string;
  name: string;
}

export interface AuditActor {
  id: string;
  full_name: string;
  username: string;
  email?: string;
  roles: AuditActorRole[];
}

export interface AuditChainNeighbors {
  prev_event_id: string | null;
  prev_event_action: string | null;
  next_event_id: string | null;
  next_event_action: string | null;
  prev_hash_matches: boolean | null;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  module: string;
  severity: AuditSeverity;
  isCritical: boolean;
  userId?: string;
  userName: string;
  actorUsername?: string;
  actorRoles: AuditActorRole[];
  cooperativeId?: string | null;
  beforePayload?: any;
  afterPayload?: any;
  ipAddress?: string;
  requestId?: string;
  createdAt: string;
  rawCreatedAt?: string;
  prevHash?: string;
  hashSha256?: string;
  chainNeighbors?: AuditChainNeighbors;
}

export interface AuditPaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
}

export interface AuditLogPageResponse {
  items: AuditLogItem[];
  pagination: AuditPaginationMeta;
}

export interface AuditListParams {
  page?: number;
  per_page?: number;
  search?: string;
  module?: string;
  severity?: string;
  entity_type?: string;
  entity_id?: string;
  actor_id?: string;
  action?: string;
  request_id?: string;
  date_from?: string;
  date_to?: string;
}

export interface AuditSummaryFacetActor {
  id: string;
  full_name: string;
  username: string;
}

export interface AuditSummaryData {
  total_events: number;
  security_events: number;
  critical_events: number;
  warning_events: number;
  info_events: number;
  unique_actors: number;
  missing_hash_count: number;
  latest_block_hash: string | null;
  latest_event_at: string | null;
  db_immutability_protected: boolean;
  hash_algorithm: string;
  module_breakdown: Record<string, number>;
  facets: {
    entity_types: string[];
    modules: string[];
    actors: AuditSummaryFacetActor[];
  };
}

export interface OcopTraceResponse {
  application: {
    id: string;
    application_number: string | null;
    status: string;
    product: {
      id: string;
      name: string | null;
      code: string | null;
    } | null;
    self_assessments_count: number;
  };
  evidences: Array<{
    id: string;
    title: string;
    evidence_type: string;
    status: string;
    versions_count: number;
    links_count: number;
  }>;
  evaluation_session: {
    id: string;
    status: string;
    evaluators_count: number;
    consolidated_score: number | null;
    proposed_classification: string | null;
  } | null;
  final_decision: {
    id: string;
    decision_number: string | null;
    decision_date: string | null;
    final_classification: string | null;
    status: string;
  } | null;
  audit_timeline: AuditLogItem[];
}

export interface MemberTraceTimelineRawItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  actor_id: string;
  actor_name?: string | null;
  actor_username?: string | null;
  actor_roles?: AuditActorRole[];
  module?: string;
  severity?: AuditSeverity;
  before?: Record<string, any>;
  after?: Record<string, any>;
  ip_address?: string | null;
  request_id?: string | null;
  prev_hash?: string | null;
  current_hash: string;
  timestamp: string;
}

export interface MemberTraceRawResponse {
  member: {
    id: string;
    member_code: string;
    full_name: string | null;
    citizen_id: string | null;
    status: string;
    admission_date: string | null;
    committed_capital: number;
  };
  audit_timeline: MemberTraceTimelineRawItem[];
}

export interface MemberTraceResponse {
  member: MemberTraceRawResponse['member'];
  audit_timeline: AuditLogItem[];
}

export interface EntityTraceResponse {
  entity_type: string;
  entity_id: string;
  module: string;
  events_count: number;
  audit_timeline: AuditLogItem[];
}

export interface HashChainVerificationResult {
  is_valid: boolean;
  integrity_score: number;
  total_blocks_checked: number;
  verified_continuous_blocks: number;
  anomaly_count: number;
  anomalies: Array<{
    event_id: string;
    action: string;
    entity_type: string;
    index: number;
    anomaly_type: string;
    description: string;
    expected: string;
    actual: string | null;
    timestamp?: string;
  }>;
  latest_block_hash: string;
  algorithm: string;
  verified_at: string;
  compliance_standard: string;
}

const normalizeSeverity = (raw: unknown): AuditSeverity => {
  const upper = String(raw || '').toUpperCase();
  if (upper === 'SECURITY' || upper === 'CRITICAL' || upper === 'WARNING' || upper === 'INFO') {
    return upper;
  }
  return 'INFO';
};

export const mapApiAuditLogToFrontend = (item: any): AuditLogItem => {
  const actorObj = item.actor && typeof item.actor === 'object' ? item.actor : null;
  const actorId = item.actor_id || item.user_id || item.userId || actorObj?.id || '';
  const resolvedName =
    actorObj?.full_name ||
    item.actor_name ||
    item.user_name ||
    item.userName ||
    (actorId ? `Tài khoản #${String(actorId).slice(0, 8)}` : 'Hệ thống tự động');

  const rawRoles = actorObj?.roles || item.actor_roles || [];
  const actorRoles: AuditActorRole[] = Array.isArray(rawRoles)
    ? rawRoles
        .map((r: any) =>
          typeof r === 'string'
            ? { code: r, name: r }
            : { code: r?.code || r?.name || '', name: r?.name || r?.code || '' }
        )
        .filter((r) => Boolean(r.code || r.name))
    : [];

  const rawTs = item.created_at || item.timestamp || '';
  const formattedCreatedAt = rawTs ? String(rawTs).replace('T', ' ').slice(0, 19) : '';

  return {
    id: String(item.id || ''),
    action: item.action || 'ACTION',
    entityType: item.entity_type || item.entityType || 'ENTITY',
    entityId: item.entity_id || item.entityId || '',
    module: item.module || 'System',
    severity: normalizeSeverity(item.severity),
    isCritical: Boolean(item.is_critical),
    userId: actorId,
    userName: resolvedName,
    actorUsername: actorObj?.username || item.actor_username || undefined,
    actorRoles,
    cooperativeId: item.cooperative_id ?? null,
    beforePayload: item.before_reference ?? item.before ?? item.before_payload ?? item.beforePayload,
    afterPayload: item.after_reference ?? item.after ?? item.after_payload ?? item.afterPayload,
    ipAddress: item.ip_address || item.ipAddress || '',
    requestId: item.request_id || item.requestId || '',
    createdAt: formattedCreatedAt,
    rawCreatedAt: rawTs ? String(rawTs) : undefined,
    prevHash: item.prev_hash || item.prevHash || '',
    hashSha256: item.current_hash || item.hash_sha256 || item.hashSha256 || '',
    chainNeighbors: item.chain_neighbors || undefined,
  };
};

const cleanParams = (params?: Record<string, any>): Record<string, any> => {
  if (!params) return {};
  const cleaned: Record<string, any> = {};
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '' && val !== 'ALL') {
      cleaned[key] = val;
    }
  });
  return cleaned;
};

export const auditApi = {
  async getAuditLogs(params?: AuditListParams): Promise<AuditLogItem[]> {
    const res = await apiClient.get<any>('/audit-logs', { params: cleanParams(params) });
    const data = Array.isArray(res.data) ? res.data : res.data?.data || [];
    return data.map(mapApiAuditLogToFrontend);
  },

  async getAuditLogsPage(params?: AuditListParams): Promise<AuditLogPageResponse> {
    const res: any = await apiClient.get<any>('/audit-logs', { params: cleanParams(params) });
    const rawItems = Array.isArray(res?.data) ? res.data : res?.data?.data || [];
    const items = rawItems.map(mapApiAuditLogToFrontend);
    const metaPagination = res?.meta?.pagination || res?.data?.meta?.pagination;

    return {
      items,
      pagination: {
        current_page: Number(metaPagination?.current_page ?? params?.page ?? 1),
        per_page: Number(metaPagination?.per_page ?? params?.per_page ?? 20),
        total: Number(metaPagination?.total ?? items.length),
        last_page: Number(metaPagination?.last_page ?? 1),
      },
    };
  },

  async getAuditSummary(params?: { date_from?: string; date_to?: string }): Promise<AuditSummaryData> {
    const res: any = await apiClient.get<any>('/audit-logs/summary', { params: cleanParams(params) });
    return res?.data?.data || res?.data || res;
  },

  async getAuditLogDetail(id: string): Promise<AuditLogItem> {
    const res: any = await apiClient.get<any>(`/audit-logs/${id}`);
    return mapApiAuditLogToFrontend(res?.data?.data || res?.data || res);
  },

  async traceOcopApplication(applicationId: string): Promise<AuditLogItem[]> {
    const res: any = await apiClient.get<any>(`/audit-logs/trace/ocop/${applicationId}`);
    const payload = res?.data?.data || res?.data || res;
    const data = Array.isArray(payload)
      ? payload
      : payload?.audit_timeline || payload?.logs || payload?.data || [];
    return (Array.isArray(data) ? data : []).map(mapApiAuditLogToFrontend);
  },

  async traceOcopApplicationDetail(applicationId: string): Promise<OcopTraceResponse> {
    const res: any = await apiClient.get<any>(`/audit-logs/trace/ocop/${applicationId}`);
    const payload = res?.data?.data || res?.data || res;
    const rawTimeline = Array.isArray(payload?.audit_timeline) ? payload.audit_timeline : [];
    return {
      application: payload?.application,
      evidences: Array.isArray(payload?.evidences) ? payload.evidences : [],
      evaluation_session: payload?.evaluation_session ?? null,
      final_decision: payload?.final_decision ?? null,
      audit_timeline: rawTimeline.map(mapApiAuditLogToFrontend),
    };
  },

  async traceMember(memberId: string): Promise<MemberTraceRawResponse> {
    const res: any = await apiClient.get<any>(`/audit-logs/trace/member/${memberId}`);
    return res?.data?.data || res?.data || res;
  },

  async traceMemberDetail(memberId: string): Promise<MemberTraceResponse> {
    const payload = await this.traceMember(memberId);
    const rawTimeline = Array.isArray(payload?.audit_timeline) ? payload.audit_timeline : [];
    return {
      member: payload?.member,
      audit_timeline: rawTimeline.map(mapApiAuditLogToFrontend),
    };
  },

  async traceEntity(entityType: string, entityId: string): Promise<EntityTraceResponse> {
    const res: any = await apiClient.get<any>('/audit-logs/trace/entity', {
      params: { entity_type: entityType, entity_id: entityId },
    });
    const payload = res?.data?.data || res?.data || res;
    const rawTimeline = Array.isArray(payload?.audit_timeline) ? payload.audit_timeline : [];
    return {
      entity_type: payload?.entity_type || entityType,
      entity_id: payload?.entity_id || entityId,
      module: payload?.module || 'System',
      events_count: Number(payload?.events_count ?? rawTimeline.length),
      audit_timeline: rawTimeline.map(mapApiAuditLogToFrontend),
    };
  },

  async verifyHashChain(): Promise<HashChainVerificationResult> {
    const res: any = await apiClient.get<any>('/audit-logs/verify/hash-chain');
    return res?.data?.data || res?.data || res;
  },
};
