import { unzipSync, strFromU8 } from 'fflate';
import type { AgrochemicalIngredient } from '@/types/agriculture';

export type IngredientImportRow = Partial<AgrochemicalIngredient> & {
  canonical_name: string;
  regulatory_status: 'ALLOWED' | 'BANNED' | 'RESTRICTED';
};

export const SAMPLE_JSON_SNIPPET = JSON.stringify(
  [
    {
      canonical_name: 'Chlorpyrifos-ethyl',
      regulatory_status: 'BANNED',
      category: 'CHEMICAL',
      default_phi_days: 999,
      safety_notes: 'Hoạt chất cấm sử dụng tại Việt Nam',
    },
    {
      canonical_name: 'Azoxystrobin',
      regulatory_status: 'ALLOWED',
      category: 'CHEMICAL',
      resistance_group: 'FRAC 11',
      formulation: 'SC',
      compatibility_tags: ['CHEM_FUNGICIDE', 'STROBILURIN'],
      default_phi_days: 7,
      recommended_dose_min: 0.4,
      recommended_dose_max: 0.6,
      dose_unit: 'L/ha',
    },
  ],
  null,
  2
);

export const TEMPLATE_EXCEL_ROWS = [
  {
    canonical_name: 'Chlorpyrifos-ethyl',
    regulatory_status: 'BANNED',
    category: 'CHEMICAL',
    resistance_group: 'IRAC 1B',
    formulation: 'EC',
    default_phi_days: 999,
    recommended_dose_min: '',
    recommended_dose_max: '',
    dose_unit: '',
    compatibility_tags: 'CHEM_INSECTICIDE',
    safety_notes: 'Hoạt chất cấm sử dụng tại Việt Nam theo Thông tư mới',
  },
  {
    canonical_name: 'Azoxystrobin',
    regulatory_status: 'ALLOWED',
    category: 'CHEMICAL',
    resistance_group: 'FRAC 11',
    formulation: 'SC',
    default_phi_days: 7,
    recommended_dose_min: 300,
    recommended_dose_max: 400,
    dose_unit: 'ml/ha',
    compatibility_tags: 'CHEM_FUNGICIDE;BROAD_FUNGICIDE',
    safety_notes: 'Phòng trừ thán thư, phấn trắng trên ớt chuông nhà màng',
  },
];

export function parseXlsxBufferToRows(buffer: ArrayBuffer): IngredientImportRow[] {
  const files = unzipSync(new Uint8Array(buffer));
  const parser = new DOMParser();

  const sharedStrings: string[] = [];
  if (files['xl/sharedStrings.xml']) {
    const ssXml = parser.parseFromString(strFromU8(files['xl/sharedStrings.xml']), 'application/xml');
    const siNodes = Array.from(ssXml.getElementsByTagName('si'));
    for (const si of siNodes) {
      const tNodes = Array.from(si.getElementsByTagName('t'));
      sharedStrings.push(tNodes.map((n) => n.textContent || '').join(''));
    }
  }

  const sheetKey = Object.keys(files).find((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k));
  if (!sheetKey) {
    throw new Error('Không tìm thấy trang tính hợp lệ trong tệp Excel (.xlsx).');
  }

  const sheetXml = parser.parseFromString(strFromU8(files[sheetKey]), 'application/xml');
  const rowNodes = Array.from(sheetXml.getElementsByTagName('row'));
  const table: string[][] = [];

  const colRefToIdx = (ref: string): number => {
    const letters = ref.replace(/[0-9]/g, '').toUpperCase();
    let idx = 0;
    for (let i = 0; i < letters.length; i += 1) {
      idx = idx * 26 + (letters.charCodeAt(i) - 64);
    }
    return Math.max(0, idx - 1);
  };

  for (const rNode of rowNodes) {
    const cells = Array.from(rNode.getElementsByTagName('c'));
    const rowVals: string[] = [];
    for (const c of cells) {
      const ref = c.getAttribute('r') || '';
      const colIdx = ref ? colRefToIdx(ref) : rowVals.length;
      const type = c.getAttribute('t');
      let val = '';
      if (type === 's') {
        const vNode = c.getElementsByTagName('v')[0];
        const ssIdx = Number(vNode?.textContent ?? -1);
        val = ssIdx >= 0 ? (sharedStrings[ssIdx] ?? '') : '';
      } else if (type === 'inlineStr') {
        const tNode = c.getElementsByTagName('t')[0];
        val = tNode?.textContent ?? '';
      } else {
        const vNode = c.getElementsByTagName('v')[0];
        val = vNode?.textContent ?? '';
      }
      rowVals[colIdx] = val.trim();
    }
    if (rowVals.some((v) => v && v.trim() !== '')) {
      table.push(rowVals);
    }
  }

  if (table.length === 0) return [];
  const headerIdx = table.findIndex((r) =>
    r.some((c) => c && (c.toLowerCase().includes('canonical') || c.toLowerCase().includes('hoạt chất')))
  );
  const dataRows = headerIdx >= 0 ? table.slice(headerIdx + 1) : table;

  const result: IngredientImportRow[] = [];
  for (const cols of dataRows) {
    const name = (cols[0] || '').trim();
    if (!name) continue;
    const statusRaw = (cols[1] || 'ALLOWED').trim().toUpperCase();
    const catRaw = (cols[2] || 'CHEMICAL').trim().toUpperCase();
    result.push({
      canonical_name: name,
      regulatory_status: (['ALLOWED', 'BANNED', 'RESTRICTED'].includes(statusRaw)
        ? statusRaw
        : 'ALLOWED') as 'ALLOWED' | 'BANNED' | 'RESTRICTED',
      category: (['CHEMICAL', 'BIO', 'MINERAL', 'FERTILIZER', 'ADJUVANT'].includes(catRaw)
        ? catRaw
        : 'CHEMICAL') as any,
      resistance_group: cols[3]?.trim() || undefined,
      formulation: cols[4]?.trim().toUpperCase() || undefined,
      default_phi_days: Number(cols[5] ?? 0) || 0,
      recommended_dose_min: cols[6] ? Number(cols[6]) : undefined,
      recommended_dose_max: cols[7] ? Number(cols[7]) : undefined,
      dose_unit: cols[8]?.trim() || undefined,
      compatibility_tags: cols[9]
        ? cols[9].split(/[;,]/).map((t) => t.trim().toUpperCase()).filter(Boolean)
        : undefined,
      safety_notes: cols[10]?.trim() || undefined,
    });
  }
  return result;
}

export function parseIngredientInput(rawText: string): IngredientImportRow[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    return arr
      .filter((row) => row && typeof row.canonical_name === 'string' && row.canonical_name.trim())
      .map((row) => ({
        canonical_name: String(row.canonical_name).trim(),
        regulatory_status: (['ALLOWED', 'BANNED', 'RESTRICTED'].includes(String(row.regulatory_status).toUpperCase())
          ? String(row.regulatory_status).toUpperCase()
          : 'ALLOWED') as 'ALLOWED' | 'BANNED' | 'RESTRICTED',
        category: (row.category || 'CHEMICAL').toUpperCase() as any,
        resistance_group: row.resistance_group || undefined,
        formulation: row.formulation || undefined,
        compatibility_tags: Array.isArray(row.compatibility_tags) ? row.compatibility_tags : undefined,
        default_phi_days: Number(row.default_phi_days ?? 0),
        recommended_dose_min: row.recommended_dose_min != null ? Number(row.recommended_dose_min) : undefined,
        recommended_dose_max: row.recommended_dose_max != null ? Number(row.recommended_dose_max) : undefined,
        dose_unit: row.dose_unit || undefined,
        safety_notes: row.safety_notes || undefined,
      }));
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const rows: IngredientImportRow[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (i === 0 && cols[0].toLowerCase().includes('canonical')) {
      continue;
    }
    if (!cols[0]) continue;
    const statusRaw = (cols[1] || 'ALLOWED').toUpperCase();
    rows.push({
      canonical_name: cols[0],
      regulatory_status: (['ALLOWED', 'BANNED', 'RESTRICTED'].includes(statusRaw)
        ? statusRaw
        : 'ALLOWED') as 'ALLOWED' | 'BANNED' | 'RESTRICTED',
      category: ((cols[2] || 'CHEMICAL').toUpperCase() as any),
      resistance_group: cols[3] || undefined,
      formulation: cols[4] || undefined,
      default_phi_days: Number(cols[5] ?? 0) || 0,
    });
  }
  return rows;
}
