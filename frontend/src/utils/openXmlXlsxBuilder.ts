import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

export interface OpenXmlSheetInput {
  name: string;
  rows: unknown[][];
  colWidths?: number[];
}

export interface ParsedOpenXmlSheet {
  name: string;
  rows: Array<Array<string | number | boolean | null>>;
  colWidths: number[];
}

export interface ParsedOpenXmlWorkbook {
  sheetNames: string[];
  sheets: ParsedOpenXmlSheet[];
}

export const sanitizeSpreadsheetCell = (value: unknown): unknown => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trimStart();
  if (/^[=+\-@\t\r]/.test(trimmed) && !/^-\d+(\.\d+)?$/.test(trimmed)) {
    return `'${value}`;
  }
  return value;
};

export const sanitizeSheetName = (rawName: string, usedNames?: Set<string>): string => {
  const cleaned =
    (rawName || 'DuLieu')
      .replace(/[:\\/?*[\]]+/g, '_')
      .trim()
      .slice(0, 31) || 'DuLieu';

  if (!usedNames) {
    return cleaned;
  }

  let candidate = cleaned;
  let suffix = 2;
  while (usedNames.has(candidate.toLowerCase())) {
    const tag = `_${suffix}`;
    candidate = `${cleaned.slice(0, 31 - tag.length)}${tag}`;
    suffix++;
  }
  usedNames.add(candidate.toLowerCase());
  return candidate;
};

export const sanitizeAoaRows = (rows: unknown[][]): unknown[][] =>
  rows.map((row) => row.map(sanitizeSpreadsheetCell));

const stripIllegalXmlChars = (input: string): string =>
  input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');

const escapeXml = (input: string): string =>
  stripIllegalXmlChars(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const unescapeXml = (input: string): string =>
  input
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');

const toColumnLetters = (oneBasedIndex: number): string => {
  let n = oneBasedIndex;
  let letters = '';
  while (n > 0) {
    const mod = (n - 1) % 26;
    letters = String.fromCharCode(65 + mod) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
};

const fromColumnLetters = (letters: string): number => {
  let result = 0;
  for (let i = 0; i < letters.length; i++) {
    result = result * 26 + (letters.charCodeAt(i) - 64);
  }
  return result;
};

/**
 * Generates an authentic, multi-sheet OpenXML (.xlsx) workbook binary using zero-dependency fflate.
 * Every string cell passes through OWASP formula-injection sanitization and XML 1.0 escaping.
 */
export const buildOpenXmlXlsxBuffer = (sheets: OpenXmlSheetInput[]): ArrayBuffer => {
  const normalizedSheets =
    sheets.length > 0 ? sheets : [{ name: 'DuLieu', rows: [] as unknown[][] }];

  const usedNames = new Set<string>();
  const sharedStrings: string[] = [];
  const sharedStringMap = new Map<string, number>();

  const getSharedStringIndex = (str: string): number => {
    const existing = sharedStringMap.get(str);
    if (existing !== undefined) {
      return existing;
    }
    const idx = sharedStrings.length;
    sharedStrings.push(str);
    sharedStringMap.set(str, idx);
    return idx;
  };

  const files: Record<string, Uint8Array> = {};
  const sheetMeta: Array<{ index: number; name: string }> = [];

  normalizedSheets.forEach((sheet, idx) => {
    const sheetIndex = idx + 1;
    const safeName = sanitizeSheetName(sheet.name, usedNames);
    sheetMeta.push({ index: sheetIndex, name: safeName });

    const sanitizedRows = sanitizeAoaRows(sheet.rows);
    const maxCols = sanitizedRows.reduce((max, r) => Math.max(max, r.length), 0);

    let colsXml = '';
    if (sheet.colWidths && sheet.colWidths.length > 0) {
      const cols = sheet.colWidths
        .map((w, cIdx) => {
          const clamped = Math.max(6, Math.min(Number(w) || 14, 80));
          return `<col min="${cIdx + 1}" max="${cIdx + 1}" width="${clamped}" customWidth="1"/>`;
        })
        .join('');
      colsXml = `<cols>${cols}</cols>`;
    } else if (maxCols > 0) {
      const cols: string[] = [];
      for (let cIdx = 0; cIdx < maxCols; cIdx++) {
        const maxLen = Math.max(
          10,
          ...sanitizedRows.map((r) => String(r[cIdx] ?? '').length)
        );
        const width = Math.min(Math.max(maxLen + 3, 12), 45);
        cols.push(`<col min="${cIdx + 1}" max="${cIdx + 1}" width="${width}" customWidth="1"/>`);
      }
      colsXml = `<cols>${cols.join('')}</cols>`;
    }

    const rowXmlParts: string[] = [];
    sanitizedRows.forEach((row, rowIdx) => {
      const excelRowNum = rowIdx + 1;
      const cellParts: string[] = [];
      row.forEach((rawVal, colIdx) => {
        const ref = `${toColumnLetters(colIdx + 1)}${excelRowNum}`;
        if (rawVal === null || rawVal === undefined || rawVal === '') {
          cellParts.push(`<c r="${ref}" s="0"/>`);
        } else if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
          cellParts.push(`<c r="${ref}" s="0"><v>${rawVal}</v></c>`);
        } else if (typeof rawVal === 'boolean') {
          cellParts.push(`<c r="${ref}" s="0" t="b"><v>${rawVal ? 1 : 0}</v></c>`);
        } else {
          const strVal = rawVal instanceof Date ? rawVal.toISOString() : String(rawVal);
          const ssIdx = getSharedStringIndex(strVal);
          cellParts.push(`<c r="${ref}" s="0" t="s"><v>${ssIdx}</v></c>`);
        }
      });
      rowXmlParts.push(`<row r="${excelRowNum}">${cellParts.join('')}</row>`);
    });

    const sheetXml =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      colsXml +
      `<sheetData>${rowXmlParts.join('')}</sheetData>` +
      '</worksheet>';

    files[`xl/worksheets/sheet${sheetIndex}.xml`] = strToU8(sheetXml);
  });

  // [Content_Types].xml
  const sheetOverrides = sheetMeta
    .map(
      (s) =>
        `<Override PartName="/xl/worksheets/sheet${s.index}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    sheetOverrides +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>' +
    '</Types>';
  files['[Content_Types].xml'] = strToU8(contentTypesXml);

  // _rels/.rels
  files['_rels/.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'
  );

  // xl/_rels/workbook.xml.rels
  const sheetRels = sheetMeta
    .map(
      (s) =>
        `<Relationship Id="rId${s.index}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${s.index}.xml"/>`
    )
    .join('');
  const stylesRelId = sheetMeta.length + 1;
  const sharedStringsRelId = sheetMeta.length + 2;

  files['xl/_rels/workbook.xml.rels'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheetRels +
      `<Relationship Id="rId${stylesRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `<Relationship Id="rId${sharedStringsRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>` +
      '</Relationships>'
  );

  // xl/workbook.xml
  const workbookSheetsXml = sheetMeta
    .map(
      (s) =>
        `<sheet name="${escapeXml(s.name)}" sheetId="${s.index}" r:id="rId${s.index}"/>`
    )
    .join('');

  files['xl/workbook.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets>${workbookSheetsXml}</sheets>` +
      '</workbook>'
  );

  // xl/styles.xml
  files['xl/styles.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>' +
      '</styleSheet>'
  );

  // xl/sharedStrings.xml
  const ssEntries = sharedStrings
    .map((s) => `<si><t xml:space="preserve">${escapeXml(s)}</t></si>`)
    .join('');

  files['xl/sharedStrings.xml'] = strToU8(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">` +
      ssEntries +
      '</sst>'
  );

  const zipped = zipSync(files, { level: 6 });
  return zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength);
};

/**
 * Parses an OpenXML (.xlsx) buffer generated by buildOpenXmlXlsxBuffer for automated test verification.
 */
export const parseOpenXmlXlsxBuffer = (buffer: ArrayBuffer): ParsedOpenXmlWorkbook => {
  const entries = unzipSync(new Uint8Array(buffer));
  const workbookXml = strFromU8(entries['xl/workbook.xml'] || new Uint8Array());
  const sharedStringsXml = strFromU8(entries['xl/sharedStrings.xml'] || new Uint8Array());

  const sharedStrings: string[] = [];
  const siRegex = /<si><t[^>]*>([\s\S]*?)<\/t><\/si>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(sharedStringsXml)) !== null) {
    sharedStrings.push(unescapeXml(siMatch[1]));
  }

  const sheetNames: string[] = [];
  const sheets: ParsedOpenXmlSheet[] = [];
  const sheetRegex = /<sheet\s+name="([^"]+)"\s+sheetId="(\d+)"/g;
  let sheetMatch: RegExpExecArray | null;

  while ((sheetMatch = sheetRegex.exec(workbookXml)) !== null) {
    const name = unescapeXml(sheetMatch[1]);
    const sheetId = Number(sheetMatch[2]);
    sheetNames.push(name);

    const sheetXml = strFromU8(entries[`xl/worksheets/sheet${sheetId}.xml`] || new Uint8Array());
    const colWidths: number[] = [];
    const colRegex = /<col\s+[^>]*width="([\d.]+)"[^>]*\/>/g;
    let colMatch: RegExpExecArray | null;
    while ((colMatch = colRegex.exec(sheetXml)) !== null) {
      colWidths.push(Number(colMatch[1]));
    }

    const rows: Array<Array<string | number | boolean | null>> = [];
    const rowRegex = /<row\s+r="(\d+)">([\s\S]*?)<\/row>/g;
    let rowMatch: RegExpExecArray | null;
    while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
      const rowXml = rowMatch[2];
      const cells: Array<string | number | boolean | null> = [];
      const cellRegex = /<c\s+r="([A-Z]+)\d+"(?:\s+s="\d+")?(?:\s+t="([^"]+)")?(?:\/>|><v>([\s\S]*?)<\/v><\/c>)/g;
      let cellMatch: RegExpExecArray | null;
      while ((cellMatch = cellRegex.exec(rowXml)) !== null) {
        const colIndex = fromColumnLetters(cellMatch[1]) - 1;
        while (cells.length < colIndex) {
          cells.push(null);
        }
        const cellType = cellMatch[2];
        const rawValue = cellMatch[3];
        if (rawValue === undefined) {
          cells[colIndex] = '';
        } else if (cellType === 's') {
          cells[colIndex] = sharedStrings[Number(rawValue)] ?? '';
        } else if (cellType === 'b') {
          cells[colIndex] = rawValue === '1';
        } else {
          cells[colIndex] = Number(rawValue);
        }
      }
      rows.push(cells);
    }

    sheets.push({ name, rows, colWidths });
  }

  return { sheetNames, sheets };
};
