import JSZip from 'jszip';

export interface ParsedExcelCell {
  value: string;
  align?: 'left' | 'center' | 'right';
  bold?: boolean;
  italic?: boolean;
  bgColor?: string;
  textColor?: string;
  isNumeric?: boolean;
  rowSpan?: number;
  colSpan?: number;
  hidden?: boolean;
}

export interface ParsedExcelSheet {
  name: string;
  rows: ParsedExcelCell[][];
  colCount: number;
  totalRows: number;
  totalCols: number;
  truncatedRows: boolean;
  truncatedCols: boolean;
  colWidthsPx: number[];
}

export interface ParsedExcelWorkbook {
  sheets: ParsedExcelSheet[];
}

interface CellStyleInfo {
  numFmtId: number;
  formatCode?: string;
  bold?: boolean;
  italic?: boolean;
  textColor?: string;
  bgColor?: string;
  align?: 'left' | 'center' | 'right';
}

const MAX_PREVIEW_ROWS = 500;
const MAX_PREVIEW_COLS = 50;

const THEME_COLOR_ORDER = [
  'lt1',
  'dk1',
  'lt2',
  'dk2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
];

function parseXml(xmlText: string): Document {
  return new DOMParser().parseFromString(xmlText, 'application/xml');
}

function getElementsByLocalName(parent: ParentNode, localName: string): Element[] {
  const result: Element[] = [];
  const all = (parent as Element | Document).getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) {
    if (all[i].localName === localName) result.push(all[i]);
  }
  return result;
}

function getDirectChild(parent: Element, localName: string): Element | null {
  for (let i = 0; i < parent.children.length; i += 1) {
    if (parent.children[i].localName === localName) return parent.children[i];
  }
  return null;
}

function getDirectChildren(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i += 1) {
    if (parent.children[i].localName === localName) out.push(parent.children[i]);
  }
  return out;
}

function normalizeZipPath(baseDir: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = (baseDir ? baseDir.split('/') : []).concat(target.split('/'));
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

export function colIndexToLabel(index: number): string {
  let n = index + 1;
  let label = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const match = ref.match(/^([A-Z]+)(\d+)$/i);
  if (!match) return null;
  const colLetters = match[1].toUpperCase();
  const rowNum = Number(match[2]) - 1;
  let colNum = 0;
  for (let i = 0; i < colLetters.length; i += 1) {
    colNum = colNum * 26 + (colLetters.charCodeAt(i) - 64);
  }
  return { row: rowNum, col: colNum - 1 };
}

function applyTintToHex(hex: string, tint: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  let r = parseInt(clean.slice(0, 2), 16);
  let g = parseInt(clean.slice(2, 4), 16);
  let b = parseInt(clean.slice(4, 6), 16);

  if (tint > 0) {
    r = Math.round(r + (255 - r) * tint);
    g = Math.round(g + (255 - g) * tint);
    b = Math.round(b + (255 - b) * tint);
  } else if (tint < 0) {
    const f = 1 + tint;
    r = Math.round(r * f);
    g = Math.round(g * f);
    b = Math.round(b * f);
  }
  const toHex = (v: number) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function extractThemePalette(themeXml: string): string[] {
  const doc = parseXml(themeXml);
  const clrScheme = getElementsByLocalName(doc, 'clrScheme')[0];
  if (!clrScheme) return [];
  const byName = new Map<string, string>();
  for (let i = 0; i < clrScheme.children.length; i += 1) {
    const child = clrScheme.children[i];
    const srgb = getElementsByLocalName(child, 'srgbClr')[0];
    const sys = getElementsByLocalName(child, 'sysClr')[0];
    const val = srgb?.getAttribute('val') || sys?.getAttribute('lastClr');
    if (val && /^[0-9a-fA-F]{6}$/.test(val)) {
      byName.set(child.localName, `#${val}`);
    }
  }
  return THEME_COLOR_ORDER.map((name) => byName.get(name) || '');
}

function resolveExcelColor(el: Element | null, themePalette: string[]): string | undefined {
  if (!el) return undefined;
  const rgb = el.getAttribute('rgb');
  if (rgb) {
    const clean = rgb.trim();
    if (clean.length === 8) {
      if (clean.slice(0, 2).toUpperCase() === '00') return undefined;
      return `#${clean.slice(2)}`;
    }
    if (clean.length === 6) return `#${clean}`;
  }
  const themeAttr = el.getAttribute('theme');
  if (themeAttr !== null) {
    const idx = Number(themeAttr);
    const base = themePalette[idx];
    if (base) {
      const tintAttr = el.getAttribute('tint');
      if (tintAttr) {
        const tint = Number(tintAttr);
        if (Number.isFinite(tint) && tint !== 0) return applyTintToHex(base, tint);
      }
      return base;
    }
  }
  return undefined;
}

function parseStyles(stylesXml: string, themePalette: string[]): CellStyleInfo[] {
  const doc = parseXml(stylesXml);

  const numFmtsMap = new Map<number, string>();
  const numFmtsEl = getElementsByLocalName(doc, 'numFmts')[0];
  if (numFmtsEl) {
    for (const nf of getDirectChildren(numFmtsEl, 'numFmt')) {
      const id = Number(nf.getAttribute('numFmtId'));
      const code = nf.getAttribute('formatCode') || '';
      if (Number.isFinite(id)) numFmtsMap.set(id, code);
    }
  }

  const fonts: Array<{ bold?: boolean; italic?: boolean; textColor?: string }> = [];
  const fontsEl = getElementsByLocalName(doc, 'fonts')[0];
  if (fontsEl) {
    for (const f of getDirectChildren(fontsEl, 'font')) {
      const bEl = getDirectChild(f, 'b');
      const bold = bEl ? bEl.getAttribute('val') !== '0' : false;
      const iEl = getDirectChild(f, 'i');
      const italic = iEl ? iEl.getAttribute('val') !== '0' : false;
      const colorEl = getDirectChild(f, 'color');
      const textColor = resolveExcelColor(colorEl, themePalette);
      fonts.push({ bold: bold || undefined, italic: italic || undefined, textColor });
    }
  }

  const fills: Array<string | undefined> = [];
  const fillsEl = getElementsByLocalName(doc, 'fills')[0];
  if (fillsEl) {
    for (const fill of getDirectChildren(fillsEl, 'fill')) {
      const pf = getDirectChild(fill, 'patternFill');
      const patternType = pf?.getAttribute('patternType');
      if (pf && patternType === 'solid') {
        const fg = getDirectChild(pf, 'fgColor');
        fills.push(resolveExcelColor(fg, themePalette));
      } else {
        fills.push(undefined);
      }
    }
  }

  const xfs: CellStyleInfo[] = [];
  const cellXfsEl = getElementsByLocalName(doc, 'cellXfs')[0];
  if (cellXfsEl) {
    for (const xf of getDirectChildren(cellXfsEl, 'xf')) {
      const numFmtId = Number(xf.getAttribute('numFmtId') || 0);
      const fontId = Number(xf.getAttribute('fontId') || 0);
      const fillId = Number(xf.getAttribute('fillId') || 0);
      const font = fonts[fontId];
      const bgColor = fillId >= 2 ? fills[fillId] : undefined; // fillId 0=none, 1=gray125 default in Excel
      const alignment = getDirectChild(xf, 'alignment');
      const horiz = alignment?.getAttribute('horizontal');
      let align: 'left' | 'center' | 'right' | undefined;
      if (horiz === 'center' || horiz === 'centerContinuous') align = 'center';
      else if (horiz === 'right') align = 'right';
      else if (horiz === 'left') align = 'left';

      xfs.push({
        numFmtId,
        formatCode: numFmtsMap.get(numFmtId),
        bold: font?.bold,
        italic: font?.italic,
        textColor: font?.textColor,
        bgColor,
        align,
      });
    }
  }

  return xfs;
}

function parseSharedStrings(xmlText: string): string[] {
  const doc = parseXml(xmlText);
  const siList = getElementsByLocalName(doc, 'si');
  return siList.map((si) => {
    const tNodes = getElementsByLocalName(si, 't');
    return tNodes.map((t) => t.textContent || '').join('');
  });
}

function isDateFormat(numFmtId: number, formatCode?: string): boolean {
  if ((numFmtId >= 14 && numFmtId <= 17) || numFmtId === 22) return true;
  if (!formatCode) return false;
  const cleaned = formatCode.replace(/"[^"]*"/g, '').toLowerCase();
  return /[dy]/.test(cleaned) && !cleaned.includes('#') && !cleaned.includes('0.00');
}

function isTimeOnlyFormat(numFmtId: number, formatCode?: string): boolean {
  if (numFmtId >= 18 && numFmtId <= 21) return true;
  if (!formatCode) return false;
  const cleaned = formatCode.replace(/"[^"]*"/g, '').toLowerCase();
  return /h+:m+/.test(cleaned) && !/[dy]/.test(cleaned);
}

function formatExcelNumber(raw: number, style?: CellStyleInfo): string {
  if (!Number.isFinite(raw)) return String(raw);
  const numFmtId = style?.numFmtId || 0;
  const code = style?.formatCode || '';

  if (isDateFormat(numFmtId, code)) {
    // Excel serial date epoch (accounting for 1900 leap year bug)
    const utcMs = Date.UTC(1899, 11, 30) + Math.round(raw * 86400000);
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const yyyy = d.getUTCFullYear();
      if (numFmtId === 22 || code.toLowerCase().includes('h:mm')) {
        const hh = String(d.getUTCHours()).padStart(2, '0');
        const min = String(d.getUTCMinutes()).padStart(2, '0');
        return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
      }
      return `${dd}/${mm}/${yyyy}`;
    }
  }

  if (isTimeOnlyFormat(numFmtId, code)) {
    const totalMinutes = Math.round((raw % 1) * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  if (numFmtId === 9 || numFmtId === 10 || code.includes('%')) {
    const pct = raw * 100;
    const decimals = numFmtId === 10 || code.includes('.00') ? 2 : code.includes('.0') ? 1 : 0;
    return `${Number(pct.toFixed(decimals))}%`;
  }

  const hasCurrencyRp = /"Rp"|Rp/i.test(code);
  const hasCurrencyUsd = /\$/.test(code);
  const hasThousands =
    [3, 4, 37, 38, 39, 40, 44].includes(numFmtId) || code.includes('#,##0') || hasCurrencyRp || hasCurrencyUsd;

  if (hasThousands) {
    const hasDecimals = [4, 39, 40, 44].includes(numFmtId) || code.includes('.00');
    const formatted = new Intl.NumberFormat('id-ID', {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: hasDecimals ? 2 : 2,
    }).format(raw);
    if (hasCurrencyRp) return `Rp ${formatted}`;
    if (hasCurrencyUsd) return `$${formatted}`;
    return formatted;
  }

  // Clean floating point artifacts (e.g. 85.30000000000001 -> 85.3)
  return String(Number(raw.toFixed(6)));
}

export async function parseXlsxBlob(blob: Blob): Promise<ParsedExcelWorkbook> {
  const zip = await JSZip.loadAsync(blob);

  let themePalette: string[] = [];
  const themeFile = zip.file('xl/theme/theme1.xml');
  if (themeFile) {
    themePalette = extractThemePalette(await themeFile.async('text'));
  }

  let sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    sharedStrings = parseSharedStrings(await ssFile.async('text'));
  }

  let styles: CellStyleInfo[] = [];
  const stylesFile = zip.file('xl/styles.xml');
  if (stylesFile) {
    styles = parseStyles(await stylesFile.async('text'), themePalette);
  }

  const relsMap = new Map<string, string>();
  const wbRelsFile = zip.file('xl/_rels/workbook.xml.rels');
  if (wbRelsFile) {
    const relsDoc = parseXml(await wbRelsFile.async('text'));
    for (const rel of getElementsByLocalName(relsDoc, 'Relationship')) {
      const id = rel.getAttribute('Id');
      const target = rel.getAttribute('Target');
      if (id && target) relsMap.set(id, target);
    }
  }

  const sheetEntries: Array<{ name: string; path: string }> = [];
  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    const wbDoc = parseXml(await wbFile.async('text'));
    for (const sh of getElementsByLocalName(wbDoc, 'sheet')) {
      const name = sh.getAttribute('name') || `Sheet ${sheetEntries.length + 1}`;
      const rId =
        sh.getAttribute('r:id') ||
        sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
      const target = rId ? relsMap.get(rId) : undefined;
      if (target) {
        const fullPath = normalizeZipPath('xl', target);
        if (zip.file(fullPath)) {
          sheetEntries.push({ name, path: fullPath });
        }
      }
    }
  }

  if (sheetEntries.length === 0) {
    const fallbackPaths = Object.keys(zip.files)
      .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/.test(p))
      .sort((a, b) => {
        const na = Number(a.match(/sheet(\d+)/)?.[1] || 0);
        const nb = Number(b.match(/sheet(\d+)/)?.[1] || 0);
        return na - nb;
      });
    fallbackPaths.forEach((path, idx) => {
      sheetEntries.push({ name: `Sheet ${idx + 1}`, path });
    });
  }

  const sheets: ParsedExcelSheet[] = [];

  for (const entry of sheetEntries) {
    const sheetFile = zip.file(entry.path);
    if (!sheetFile) continue;

    const doc = parseXml(await sheetFile.async('text'));
    const cellMap = new Map<string, ParsedExcelCell>();
    let maxRowIdx = -1;
    let maxColIdx = -1;

    // Column widths
    const colWidthByIdx = new Map<number, number>();
    const colsEl = getElementsByLocalName(doc, 'cols')[0];
    if (colsEl) {
      for (const colEl of getDirectChildren(colsEl, 'col')) {
        const min = Number(colEl.getAttribute('min') || 1) - 1;
        const max = Number(colEl.getAttribute('max') || min + 1) - 1;
        const widthChars = Number(colEl.getAttribute('width') || 0);
        if (widthChars > 0) {
          const px = Math.max(56, Math.min(340, Math.round(widthChars * 7.5 + 12)));
          for (let c = min; c <= Math.min(max, MAX_PREVIEW_COLS - 1); c += 1) {
            colWidthByIdx.set(c, px);
          }
        }
      }
    }

    const sheetData = getElementsByLocalName(doc, 'sheetData')[0];
    if (sheetData) {
      const rowEls = getDirectChildren(sheetData, 'row');
      for (let rOrder = 0; rOrder < rowEls.length; rOrder += 1) {
        const rowEl = rowEls[rOrder];
        const explicitRowNum = Number(rowEl.getAttribute('r'));
        const rowIdx = Number.isFinite(explicitRowNum) && explicitRowNum > 0 ? explicitRowNum - 1 : rOrder;

        const cEls = getDirectChildren(rowEl, 'c');
        for (let cOrder = 0; cOrder < cEls.length; cOrder += 1) {
          const cEl = cEls[cOrder];
          const refAttr = cEl.getAttribute('r');
          const parsedRef = refAttr ? parseCellRef(refAttr) : { row: rowIdx, col: cOrder };
          if (!parsedRef) continue;

          const { row, col } = parsedRef;
          const type = cEl.getAttribute('t') || 'n';
          const styleIdx = cEl.getAttribute('s') !== null ? Number(cEl.getAttribute('s')) : -1;
          const style = styleIdx >= 0 ? styles[styleIdx] : undefined;

          let value = '';
          let isNumeric = false;

          if (type === 's') {
            const vEl = getDirectChild(cEl, 'v');
            const idx = Number(vEl?.textContent || -1);
            value = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
          } else if (type === 'inlineStr') {
            const isEl = getDirectChild(cEl, 'is');
            value = isEl
              ? getElementsByLocalName(isEl, 't')
                  .map((t) => t.textContent || '')
                  .join('')
              : '';
          } else if (type === 'str' || type === 'e') {
            value = getDirectChild(cEl, 'v')?.textContent || '';
          } else if (type === 'b') {
            value = getDirectChild(cEl, 'v')?.textContent === '1' ? 'TRUE' : 'FALSE';
          } else {
            const rawText = getDirectChild(cEl, 'v')?.textContent || '';
            if (rawText !== '') {
              const num = Number(rawText);
              if (Number.isFinite(num)) {
                value = formatExcelNumber(num, style);
                isNumeric = !isDateFormat(style?.numFmtId || 0, style?.formatCode);
              } else {
                value = rawText;
              }
            }
          }

          const hasStyleBg = !!style?.bgColor;
          if (value !== '' || hasStyleBg) {
            if (row > maxRowIdx) maxRowIdx = row;
            if (col > maxColIdx) maxColIdx = col;

            if (row < MAX_PREVIEW_ROWS && col < MAX_PREVIEW_COLS) {
              cellMap.set(`${row}:${col}`, {
                value,
                align: style?.align || (isNumeric ? 'right' : 'left'),
                bold: style?.bold,
                italic: style?.italic,
                bgColor: style?.bgColor,
                textColor: style?.textColor,
                isNumeric,
              });
            }
          }
        }
      }
    }

    // Track merge bounds too
    const merges: Array<{ r1: number; c1: number; r2: number; c2: number }> = [];
    const mergeCellsEl = getElementsByLocalName(doc, 'mergeCells')[0];
    if (mergeCellsEl) {
      for (const mc of getDirectChildren(mergeCellsEl, 'mergeCell')) {
        const ref = mc.getAttribute('ref') || '';
        const [startRef, endRef] = ref.split(':');
        if (!startRef || !endRef) continue;
        const start = parseCellRef(startRef);
        const end = parseCellRef(endRef);
        if (!start || !end) continue;
        if (end.row > maxRowIdx) maxRowIdx = end.row;
        if (end.col > maxColIdx) maxColIdx = end.col;
        merges.push({ r1: start.row, c1: start.col, r2: end.row, c2: end.col });
      }
    }

    const totalRows = Math.max(0, maxRowIdx + 1);
    const totalCols = Math.max(0, maxColIdx + 1);
    const renderRows = Math.min(totalRows, MAX_PREVIEW_ROWS);
    const renderCols = Math.min(totalCols, MAX_PREVIEW_COLS);

    const grid: ParsedExcelCell[][] = [];
    for (let r = 0; r < renderRows; r += 1) {
      const rowArr: ParsedExcelCell[] = [];
      for (let c = 0; c < renderCols; c += 1) {
        rowArr.push(cellMap.get(`${r}:${c}`) || { value: '' });
      }
      grid.push(rowArr);
    }

    // Apply merges safely within rendered grid bounds
    for (const m of merges) {
      if (m.r1 >= renderRows || m.c1 >= renderCols) continue;
      const r2 = Math.min(m.r2, renderRows - 1);
      const c2 = Math.min(m.c2, renderCols - 1);
      const anchor = grid[m.r1][m.c1];
      if (!anchor || anchor.hidden) continue;
      const rowSpan = r2 - m.r1 + 1;
      const colSpan = c2 - m.c1 + 1;
      if (rowSpan > 1) anchor.rowSpan = rowSpan;
      if (colSpan > 1) anchor.colSpan = colSpan;
      for (let r = m.r1; r <= r2; r += 1) {
        for (let c = m.c1; c <= c2; c += 1) {
          if (r === m.r1 && c === m.c1) continue;
          grid[r][c] = { value: '', hidden: true };
        }
      }
    }

    const colWidthsPx: number[] = [];
    for (let c = 0; c < renderCols; c += 1) {
      colWidthsPx.push(colWidthByIdx.get(c) || 120);
    }

    sheets.push({
      name: entry.name,
      rows: grid,
      colCount: renderCols,
      totalRows,
      totalCols,
      truncatedRows: totalRows > MAX_PREVIEW_ROWS,
      truncatedCols: totalCols > MAX_PREVIEW_COLS,
      colWidthsPx,
    });
  }

  return { sheets };
}
