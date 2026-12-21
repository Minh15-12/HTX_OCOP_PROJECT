import { apiClient } from '@/services/apiClient';

export type NodeLevel = 'group' | 'criterion' | 'indicator';

export interface EditableNode {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  max_score?: number | string;
  mandatory?: boolean;
}

export interface NodeTarget {
  level: NodeLevel;
  parentId: string; // versionId | groupId | criterionId
  node?: EditableNode; // không có node = tạo mới
}

export interface NodePayload {
  code?: string;
  name: string;
  description?: string;
  max_score?: number;
  mandatory?: boolean;
  display_order?: number;
}

export const LEVEL_LABEL: Record<NodeLevel, string> = {
  group: 'nhóm',
  criterion: 'tiêu chí',
  indicator: 'chỉ tiêu',
};

const createUrl = ({ level, parentId }: NodeTarget) =>
  ({
    group: `/ocop/criteria-versions/${parentId}/groups`,
    criterion: `/ocop/criteria-groups/${parentId}/criteria`,
    indicator: `/ocop/criteria/${parentId}/indicators`,
  })[level];

const nodeUrl = (target: NodeTarget) =>
  target.level === 'indicator'
    ? `/ocop/indicators/${target.node?.id}`
    : `${createUrl(target)}/${target.node?.id}`;

export const saveNode = (target: NodeTarget, payload: NodePayload) =>
  target.node ? apiClient.patch(nodeUrl(target), payload) : apiClient.post(createUrl(target), payload);

export const deleteNode = (target: NodeTarget) => apiClient.delete(nodeUrl(target));

export const archiveVersion = (id: string) => apiClient.post(`/ocop/criteria-versions/${id}/archive`);

export const deleteVersion = (id: string) => apiClient.delete(`/ocop/criteria-versions/${id}`);

interface ScoredGroup {
  criteria?: { indicators?: { max_score?: number | string }[] }[];
}

/** Chỉ cộng cấp chỉ tiêu, giống cách backend kiểm tra khi phát hành. */
export const totalScoreOf = (groups: ScoredGroup[]): number => {
  const cents = groups
    .flatMap((g) => g.criteria ?? [])
    .flatMap((c) => c.indicators ?? [])
    .reduce((sum, i) => sum + Math.round(Number(i.max_score ?? 0) * 100), 0);
  return cents / 100;
};

export const scoreState = (total: number) => {
  const diff = Math.round(total * 100) - 10000;
  if (diff === 0) return { valid: true, tone: 'ok' as const, message: 'Đủ 100.0đ' };
  const amount = Number((Math.abs(diff) / 100).toFixed(2));
  return diff < 0
    ? { valid: false, tone: 'under' as const, message: `Còn thiếu ${amount}đ` }
    : { valid: false, tone: 'over' as const, message: `Thừa ${amount}đ` };
};
