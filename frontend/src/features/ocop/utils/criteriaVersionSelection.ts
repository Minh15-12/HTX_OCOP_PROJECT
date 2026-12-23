import { normalizeProductGroupCode } from './productGroupCode';

/**
 * FE-03: chọn phiên bản bộ tiêu chí khi lập hồ sơ mới.
 * Chỉ phiên bản đang phát hành mới được dùng; DRAFT và ARCHIVED/RETIRED bị loại.
 */
export interface CriteriaVersionLite {
  id: string;
  framework_id?: string | null;
  framework?: {
    id: string;
    code: string;
    name: string;
    legal_document_number?: string | null;
    status?: string | null;
  } | null;
  product_group_code?: string | null;
  status?: string | null;
  version_code?: string | null;
  name?: string | null;
  effective_from?: string | null;
  effective_to?: string | null;
}

/** Trạng thái được phép dùng cho hồ sơ mới (backend coi PUBLISHED và ACTIVE là đang phát hành). */
export const ISSUABLE_VERSION_STATUSES = ['PUBLISHED', 'ACTIVE'] as const;

const isIssuable = (v: CriteriaVersionLite): boolean =>
  ISSUABLE_VERSION_STATUSES.includes(String(v.status ?? '').toUpperCase() as 'PUBLISHED' | 'ACTIVE');

/** Lấy danh sách từ response API ({data:{data:[]}}, {data:[]} hoặc mảng). */
export function extractVersionList(res: unknown): CriteriaVersionLite[] {
  const r = res as { data?: { data?: unknown } | unknown } | unknown[] | null | undefined;
  const level1 = Array.isArray(r) ? r : (r as { data?: unknown } | null | undefined)?.data;
  const level2 = Array.isArray(level1) ? level1 : (level1 as { data?: unknown } | null | undefined)?.data;
  return Array.isArray(level2) ? (level2 as CriteriaVersionLite[]) : [];
}

/** Chỉ giữ phiên bản đang phát hành; bản mới hiệu lực nhất đứng đầu. */
export function selectIssuableVersions(list: CriteriaVersionLite[]): CriteriaVersionLite[] {
  return list
    .filter(isIssuable)
    .sort((a, b) => String(b.effective_from ?? '').localeCompare(String(a.effective_from ?? '')));
}

/** Giữ lựa chọn hiện tại nếu còn hợp lệ; nếu chưa chọn, ưu tiên bản khớp bộ sản phẩm (SP01..SP26) rồi mới đến bản mới nhất. */
export function pickDefaultVersionId(
  issuable: CriteriaVersionLite[],
  currentId?: string,
  preferredProductGroupCode?: string | null
): string {
  if (currentId && issuable.some((v) => v.id === currentId)) return currentId;
  const targetGroup = normalizeProductGroupCode(preferredProductGroupCode);
  if (targetGroup) {
    const matched = issuable.find(
      (v) => normalizeProductGroupCode(v.product_group_code) === targetGroup
    );
    if (matched) return matched.id;
  }
  return issuable[0]?.id ?? '';
}

/** Tìm phiên bản đang phát hành khớp mã bộ sản phẩm (`SPxx`), phục vụ cảnh báo lệch ở Wizard. */
export function findMatchingVersionForGroup(
  issuable: CriteriaVersionLite[],
  preferredProductGroupCode?: string | null
): CriteriaVersionLite | undefined {
  const targetGroup = normalizeProductGroupCode(preferredProductGroupCode);
  if (!targetGroup) return undefined;
  return issuable.find(
    (v) => normalizeProductGroupCode(v.product_group_code) === targetGroup
  );
}
