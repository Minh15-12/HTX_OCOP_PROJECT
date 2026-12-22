import { OCOP_26_SUB_PRODUCT_SETS, type OcopSubProductSet } from '../data/criteriaCatalogData';

/**
 * Chuẩn hóa mã bộ sản phẩm linh hoạt, không giới hạn số lượng bộ sản phẩm.
 * Hỗ trợ mọi số thứ tự (`sp-01`, `SP1`, `27`, `SP100` -> `SP01`, `SP27`, `SP100`)
 * cũng như mã tùy biến (`DU-LICH-SO`, `SP-MOI-01`).
 */
export function normalizeProductGroupCode(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const match = /^(?:SP[-_]?)?0*(\d+)$/i.exec(trimmed);
  if (match) {
    const num = Number(match[1]);
    if (Number.isFinite(num) && num >= 1) {
      const padded = num < 10 ? String(num).padStart(2, '0') : String(num);
      return `SP${padded}`.slice(0, 50);
    }
  }

  return trimmed.toUpperCase().slice(0, 50);
}

/**
 * Chuyển mã chuẩn (`SP01`..`SP26`) sang `id` danh mục tham chiếu nếu có khớp; trả null nếu là bộ sản phẩm mới ngoài danh mục tham chiếu.
 */
export function toSubSetId(raw?: string | null): string | null {
  const normalized = normalizeProductGroupCode(raw);
  if (!normalized) return null;
  const match = /^SP(\d{2})$/.exec(normalized);
  if (!match) return null;
  const candidate = `sp-${match[1]}`;
  return OCOP_26_SUB_PRODUCT_SETS.some((s) => s.id === candidate) ? candidate : null;
}

export function findSubProductSet(raw?: string | null): OcopSubProductSet | undefined {
  const id = toSubSetId(raw);
  if (!id) return undefined;
  return OCOP_26_SUB_PRODUCT_SETS.find((s) => s.id === id);
}

/**
 * Khớp gần đúng tên nhóm sản phẩm con (`subCategory`, VD: "Rau, củ, quả, hạt tươi") sang mã `SPxx`.
 */
export function inferProductGroupCodeFromText(text?: string | null): string | null {
  if (!text) return null;
  const direct = normalizeProductGroupCode(text);
  if (direct && /^SP\d+$/.test(direct)) return direct;

  const clean = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!clean) return null;

  for (const sub of OCOP_26_SUB_PRODUCT_SETS) {
    const normalizedName = sub.name
      .toLowerCase()
      .replace(/^bộ sản phẩm:\s*/i, '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
    if (normalizedName === clean || normalizedName.includes(clean) || clean.includes(normalizedName)) {
      return normalizeProductGroupCode(sub.id);
    }
  }
  return null;
}
