import JSZip from 'jszip';

export interface ParsedCustomPath {
  d: string;
  viewBoxW: number;
  viewBoxH: number;
}

export interface ParsedSrcRect {
  l: number;
  t: number;
  r: number;
  b: number;
}

export interface ParsedInsetsPt {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ParsedTextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  uppercase?: boolean;
  color?: string;
  fontSizePt?: number;
  fontFamily?: string;
  fontWeight?: number;
  letterSpacingPt?: number;
}

export interface ParsedParagraph {
  runs: ParsedTextRun[];
  align?: 'left' | 'center' | 'right' | 'justify';
  isBullet?: boolean;
  lineHeightMult?: number;
  lineHeightPt?: number;
  spaceBeforePt?: number;
  spaceAfterPt?: number;
}

export type ParsedSlideElement =
  | {
      kind: 'shape';
      id: string;
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      wPt: number;
      hPt: number;
      fillColor?: string;
      bgImageSrc?: string;
      srcRect?: ParsedSrcRect;
      borderColor?: string;
      borderWidthPt?: number;
      borderRadius?: string;
      customPath?: ParsedCustomPath;
      rotationDeg?: number;
      flipH?: boolean;
      flipV?: boolean;
      verticalAlign?: 'top' | 'middle' | 'bottom';
      insetsPt?: ParsedInsetsPt;
      paragraphs: ParsedParagraph[];
    }
  | {
      kind: 'image';
      id: string;
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      wPt: number;
      hPt: number;
      src: string;
      alt: string;
      srcRect?: ParsedSrcRect;
      borderRadius?: string;
      customPath?: ParsedCustomPath;
      borderColor?: string;
      borderWidthPt?: number;
      rotationDeg?: number;
      flipH?: boolean;
      flipV?: boolean;
    }
  | {
      kind: 'table';
      id: string;
      xPct: number;
      yPct: number;
      wPct: number;
      hPct: number;
      rows: string[][];
    };

export interface ParsedSlide {
  index: number; // 1-based
  title: string;
  backgroundColor: string;
  backgroundImageSrc?: string;
  elements: ParsedSlideElement[];
  notes?: string;
  plainText: string;
}

export interface ParsedPptxDeck {
  slideCount: number;
  widthEmu: number;
  heightEmu: number;
  widthPt: number;
  aspectRatio: number;
  slides: ParsedSlide[];
  googleFonts: string[];
  objectUrls: string[];
}

interface CoordMapper {
  mapRect: (x: number, y: number, cx: number, cy: number) => {
    xPct: number;
    yPct: number;
    wPct: number;
    hPct: number;
  };
  scaleX: number;
  scaleY: number;
}

interface ThemeData {
  colors: Map<string, string>;
  majorFont?: string;
  minorFont?: string;
}

const EMU_PER_PT = 12700;
const DEFAULT_WIDTH_EMU = 12192000; // 16:9 widescreen (960pt)
const DEFAULT_HEIGHT_EMU = 6858000; // 540pt

const DIRECT_GOOGLE_FONTS = new Set<string>([
  'Poppins',
  'Montserrat',
  'Inter',
  'Plus Jakarta Sans',
  'DM Sans',
  'Lato',
  'Open Sans',
  'Roboto',
  'Raleway',
  'Nunito',
  'Nunito Sans',
  'Quicksand',
  'Work Sans',
  'Rubik',
  'Manrope',
  'Outfit',
  'Space Grotesk',
  'Questrial',
  'League Spartan',
  'Bebas Neue',
  'Oswald',
  'Playfair Display',
  'Merriweather',
  'Lora',
  'PT Sans',
  'PT Serif',
  'Source Sans 3',
  'Barlow',
  'Mulish',
  'Josefin Sans',
  'Archivo',
  'Sora',
  'Lexend',
  'Syne',
  'Fredoka',
  'Prompt',
  'Kanit',
  'Comfortaa',
  'Varela Round',
  'Ubuntu',
  'Fira Sans',
  'Bitter',
  'Libre Baskerville',
  'Crimson Text',
  'Cormorant Garamond',
  'Dancing Script',
  'Pacifico',
  'Caveat',
  'Abril Fatface',
  'Anton',
  'Righteous',
  'Exo 2',
  'Titillium Web',
  'Karla',
  'Heebo',
  'Cabin',
  'Hind',
  'Catamaran',
  'Asap',
  'Figtree',
  'Urbanist',
  'Jost',
  'Red Hat Display',
  'Bricolage Grotesque',
  'Onest',
  'Albert Sans',
  'Be Vietnam Pro',
  'Kumbh Sans',
  'Epilogue',
  'Sen',
  'Chivo',
  'Signika',
  'Arimo',
  'Tinos',
  'Gelasio',
  'Carlito',
  'Caladea',
]);

const FONT_ALIASES: Record<string, string> = {
  'garet': 'Poppins',
  'canva sans': 'Plus Jakarta Sans',
  'glacial indifference': 'Jost',
  'codec pro': 'Outfit',
  'codec warm': 'Outfit',
  'agrandir': 'Space Grotesk',
  'now': 'Jost',
  'now alt': 'Jost',
  'kollektif': 'DM Sans',
  'tt commons': 'Plus Jakarta Sans',
  'tt norms': 'Plus Jakarta Sans',
  'nexa': 'Montserrat',
  'gotham': 'Montserrat',
  'proxima nova': 'Montserrat',
  'avenir': 'Nunito Sans',
  'avenir next': 'Nunito Sans',
  'century gothic': 'Jost',
  'calibri': 'Carlito',
  'cambria': 'Caladea',
  'arial': 'Arimo',
  'helvetica': 'Arimo',
  'times new roman': 'Tinos',
  'horizon': 'Syne',
  'lovelo': 'Montserrat',
  'brittany': 'Dancing Script',
  'the seasons': 'Cormorant Garamond',
  'nourd': 'Poppins',
  'source sans pro': 'Source Sans 3',
  'open sans condensed': 'Open Sans',
  'league gothic': 'Oswald',
  'spartan': 'League Spartan',
  'futura': 'Jost',
  'gill sans': 'Lato',
  'trebuchet ms': 'Fira Sans',
  'verdana': 'Open Sans',
  'georgia': 'Gelasio',
};

const WEIGHT_SUFFIX_PATTERNS: Array<{ regex: RegExp; weight: number }> = [
  { regex: /\s+(extra\s*black|ultra\s*black|heavy\s*black)$/i, weight: 900 },
  { regex: /\s+(black|ultra)$/i, weight: 900 },
  { regex: /\s+(extra\s*bold|ultra\s*bold|heavy)$/i, weight: 800 },
  { regex: /\s+(semi\s*bold|demi\s*bold|semibold|demibold)$/i, weight: 600 },
  { regex: /\s+(bold)$/i, weight: 700 },
  { regex: /\s+(medium)$/i, weight: 500 },
  { regex: /\s+(regular|book|normal|roman)$/i, weight: 400 },
  { regex: /\s+(extra\s*light|ultra\s*light)$/i, weight: 200 },
  { regex: /\s+(light)$/i, weight: 300 },
  { regex: /\s+(thin|hairline)$/i, weight: 100 },
];

function resolveFontSpec(
  rawTypeface: string | undefined,
  theme: ThemeData,
  googleFontsUsed: Set<string>
): { fontFamily?: string; impliedWeight?: number } {
  if (!rawTypeface) return {};
  let tf = rawTypeface.trim();
  if (!tf) return {};
  if (tf === '+mj-lt' || tf === '+mj-ea' || tf === '+mj-cs') {
    tf = theme.majorFont || '';
  } else if (tf === '+mn-lt' || tf === '+mn-ea' || tf === '+mn-cs') {
    tf = theme.minorFont || '';
  }
  if (!tf) return {};

  let impliedWeight: number | undefined;
  let baseName = tf;
  for (const { regex, weight } of WEIGHT_SUFFIX_PATTERNS) {
    if (regex.test(baseName)) {
      impliedWeight = weight;
      baseName = baseName.replace(regex, '').trim();
      break;
    }
  }

  const lowerBase = baseName.toLowerCase();
  const aliasTarget = FONT_ALIASES[lowerBase];
  if (aliasTarget) {
    if (DIRECT_GOOGLE_FONTS.has(aliasTarget)) {
      googleFontsUsed.add(aliasTarget);
    }
    return {
      fontFamily: `"${baseName}", "${aliasTarget}", sans-serif`,
      impliedWeight,
    };
  }

  // Case-insensitive match against known Google Fonts
  for (const gf of DIRECT_GOOGLE_FONTS) {
    if (gf.toLowerCase() === lowerBase) {
      googleFontsUsed.add(gf);
      return {
        fontFamily: `"${gf}", sans-serif`,
        impliedWeight,
      };
    }
  }

  return {
    fontFamily: `"${baseName}", "Plus Jakarta Sans", sans-serif`,
    impliedWeight,
  };
}

function parseXml(xmlText: string): Document {
  const parser = new DOMParser();
  return parser.parseFromString(xmlText, 'application/xml');
}

function getElementsByLocalName(parent: ParentNode, localName: string): Element[] {
  const result: Element[] = [];
  const all = (parent as Element | Document).getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    if (el.localName === localName) result.push(el);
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

function applyAlphaToHex(hex: string, colorEl: Element): string {
  const alphaEl = getDirectChild(colorEl, 'alpha');
  if (!alphaEl) return hex;
  const val = Number(alphaEl.getAttribute('val'));
  if (!Number.isFinite(val) || val >= 100000) return hex;
  const a = Math.max(0, Math.min(1, val / 100000));
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`;
}

function readColorFromFill(node: Element | null, themeColors: Map<string, string>): string | undefined {
  if (!node) return undefined;
  const srgb = getElementsByLocalName(node, 'srgbClr')[0];
  if (srgb) {
    const val = srgb.getAttribute('val');
    if (val && /^[0-9a-fA-F]{6}$/.test(val)) {
      return applyAlphaToHex(`#${val}`, srgb);
    }
  }
  const scheme = getElementsByLocalName(node, 'schemeClr')[0];
  if (scheme) {
    const val = scheme.getAttribute('val');
    let resolved: string | undefined;
    if (val && themeColors.has(val)) resolved = themeColors.get(val);
    else if (val === 'lt1' || val === 'bg1') resolved = '#FFFFFF';
    else if (val === 'dk1' || val === 'tx1') resolved = '#1E293B';
    else if (val === 'dk2' || val === 'tx2') resolved = '#142B50';
    else if (val === 'accent1') resolved = '#2563EB';
    else if (val === 'accent2') resolved = '#0F766E';
    if (resolved) return applyAlphaToHex(resolved, scheme);
  }
  return undefined;
}

function extractThemeData(themeXml: string): ThemeData {
  const colors = new Map<string, string>();
  const doc = parseXml(themeXml);
  const clrScheme = getElementsByLocalName(doc, 'clrScheme')[0];
  if (clrScheme) {
    for (let i = 0; i < clrScheme.children.length; i += 1) {
      const entry = clrScheme.children[i];
      const name = entry.localName;
      const srgb = getElementsByLocalName(entry, 'srgbClr')[0];
      const sys = getElementsByLocalName(entry, 'sysClr')[0];
      const hex = srgb?.getAttribute('val') || sys?.getAttribute('lastClr');
      if (hex && /^[0-9a-fA-F]{6}$/.test(hex)) {
        colors.set(name, `#${hex}`);
      }
    }
    if (colors.has('lt1')) colors.set('bg1', colors.get('lt1')!);
    if (colors.has('dk1')) colors.set('tx1', colors.get('dk1')!);
    if (colors.has('lt2')) colors.set('bg2', colors.get('lt2')!);
    if (colors.has('dk2')) colors.set('tx2', colors.get('dk2')!);
  }

  const fontScheme = getElementsByLocalName(doc, 'fontScheme')[0];
  let majorFont: string | undefined;
  let minorFont: string | undefined;
  if (fontScheme) {
    const maj = getDirectChild(fontScheme, 'majorFont');
    const min = getDirectChild(fontScheme, 'minorFont');
    majorFont = maj ? getDirectChild(maj, 'latin')?.getAttribute('typeface') || undefined : undefined;
    minorFont = min ? getDirectChild(min, 'latin')?.getAttribute('typeface') || undefined : undefined;
  }

  return { colors, majorFont, minorFont };
}

function extractRels(relsXml: string): Map<string, string> {
  const map = new Map<string, string>();
  const doc = parseXml(relsXml);
  const rels = getElementsByLocalName(doc, 'Relationship');
  for (const rel of rels) {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    if (id && target) map.set(id, target);
  }
  return map;
}

function getBorderRadiusFromGeom(
  spPr: Element | null,
  hPt: number,
  wPt: number,
  deckWidthPt: number
): string | undefined {
  if (!spPr) return undefined;
  const prstGeom = getDirectChild(spPr, 'prstGeom');
  const prst = prstGeom?.getAttribute('prst');
  if (!prst) return undefined;

  if (prst === 'ellipse' || prst === 'oval') {
    return '50%';
  }
  if (prst === 'roundRect') {
    const avLst = getDirectChild(prstGeom!, 'avLst');
    const gd = avLst ? getDirectChild(avLst, 'gd') : null;
    const fmla = gd?.getAttribute('fmla') || '';
    const match = fmla.match(/val\s+(\d+)/);
    const minDimPt = Math.min(hPt, wPt);
    const adj = match ? Number(match[1]) : 16667;
    if (adj >= 45000) return '9999px';
    const radiusPt = minDimPt * (adj / 100000);
    const cqw = (radiusPt / deckWidthPt) * 100;
    return `${cqw.toFixed(3)}cqw`;
  }
  return undefined;
}

function resolveCoordVal(raw: string | null, axisSize: number): number {
  if (!raw) return 0;
  const num = Number(raw);
  if (Number.isFinite(num)) return num;
  if (raw === 'l' || raw === 't') return 0;
  if (raw === 'r' || raw === 'b' || raw === 'w' || raw === 'h') return axisSize;
  if (raw === 'wd2' || raw === 'hd2' || raw === 'hc' || raw === 'vc') return axisSize / 2;
  return 0;
}

function fmtSvgNum(n: number): string {
  return Number.isFinite(n) ? Number(n.toFixed(3)).toString() : '0';
}

function parseCustGeomToSvgPath(
  spPr: Element | null,
  wPt: number,
  hPt: number,
  rawCxEmu: number,
  rawCyEmu: number
): ParsedCustomPath | undefined {
  if (!spPr || wPt <= 0 || hPt <= 0) return undefined;
  const custGeom = getDirectChild(spPr, 'custGeom');
  if (!custGeom) return undefined;
  const pathLst = getDirectChild(custGeom, 'pathLst');
  if (!pathLst) return undefined;

  const paths = getDirectChildren(pathLst, 'path');
  if (paths.length === 0) return undefined;

  const dSegments: string[] = [];

  for (const p of paths) {
    const pathW = Number(p.getAttribute('w')) || rawCxEmu || 21600;
    const pathH = Number(p.getAttribute('h')) || rawCyEmu || 21600;
    if (pathW <= 0 || pathH <= 0) continue;

    const sx = wPt / pathW;
    const sy = hPt / pathH;

    let curX = 0;
    let curY = 0;
    let startX = 0;
    let startY = 0;

    for (let i = 0; i < p.children.length; i += 1) {
      const cmd = p.children[i];
      const name = cmd.localName;

      if (name === 'moveTo') {
        const pt = getDirectChild(cmd, 'pt');
        if (!pt) continue;
        curX = resolveCoordVal(pt.getAttribute('x'), pathW) * sx;
        curY = resolveCoordVal(pt.getAttribute('y'), pathH) * sy;
        startX = curX;
        startY = curY;
        dSegments.push(`M ${fmtSvgNum(curX)} ${fmtSvgNum(curY)}`);
      } else if (name === 'lnTo') {
        const pt = getDirectChild(cmd, 'pt');
        if (!pt) continue;
        curX = resolveCoordVal(pt.getAttribute('x'), pathW) * sx;
        curY = resolveCoordVal(pt.getAttribute('y'), pathH) * sy;
        dSegments.push(`L ${fmtSvgNum(curX)} ${fmtSvgNum(curY)}`);
      } else if (name === 'cubicBezTo') {
        const pts = getDirectChildren(cmd, 'pt');
        if (pts.length < 3) continue;
        const x1 = resolveCoordVal(pts[0].getAttribute('x'), pathW) * sx;
        const y1 = resolveCoordVal(pts[0].getAttribute('y'), pathH) * sy;
        const x2 = resolveCoordVal(pts[1].getAttribute('x'), pathW) * sx;
        const y2 = resolveCoordVal(pts[1].getAttribute('y'), pathH) * sy;
        const x3 = resolveCoordVal(pts[2].getAttribute('x'), pathW) * sx;
        const y3 = resolveCoordVal(pts[2].getAttribute('y'), pathH) * sy;
        curX = x3;
        curY = y3;
        dSegments.push(
          `C ${fmtSvgNum(x1)} ${fmtSvgNum(y1)} ${fmtSvgNum(x2)} ${fmtSvgNum(y2)} ${fmtSvgNum(x3)} ${fmtSvgNum(y3)}`
        );
      } else if (name === 'quadBezTo') {
        const pts = getDirectChildren(cmd, 'pt');
        if (pts.length < 2) continue;
        const x1 = resolveCoordVal(pts[0].getAttribute('x'), pathW) * sx;
        const y1 = resolveCoordVal(pts[0].getAttribute('y'), pathH) * sy;
        const x2 = resolveCoordVal(pts[1].getAttribute('x'), pathW) * sx;
        const y2 = resolveCoordVal(pts[1].getAttribute('y'), pathH) * sy;
        curX = x2;
        curY = y2;
        dSegments.push(`Q ${fmtSvgNum(x1)} ${fmtSvgNum(y1)} ${fmtSvgNum(x2)} ${fmtSvgNum(y2)}`);
      } else if (name === 'arcTo') {
        const wR = resolveCoordVal(cmd.getAttribute('wR'), pathW) * sx;
        const hR = resolveCoordVal(cmd.getAttribute('hR'), pathH) * sy;
        const stAng = Number(cmd.getAttribute('stAng') || 0);
        const swAng = Number(cmd.getAttribute('swAng') || 0);
        if (wR <= 0 || hR <= 0 || swAng === 0) continue;

        const stRad = (stAng / 60000) * (Math.PI / 180);
        const swRad = (swAng / 60000) * (Math.PI / 180);
        const cx = curX - wR * Math.cos(stRad);
        const cy = curY - hR * Math.sin(stRad);
        const sweep = swAng >= 0 ? 1 : 0;

        if (Math.abs(swAng) >= 359.9 * 60000) {
          const midRad = stRad + swRad / 2;
          const endRad = stRad + swRad;
          const midX = cx + wR * Math.cos(midRad);
          const midY = cy + hR * Math.sin(midRad);
          const endX = cx + wR * Math.cos(endRad);
          const endY = cy + hR * Math.sin(endRad);
          dSegments.push(
            `A ${fmtSvgNum(wR)} ${fmtSvgNum(hR)} 0 0 ${sweep} ${fmtSvgNum(midX)} ${fmtSvgNum(midY)}`
          );
          dSegments.push(
            `A ${fmtSvgNum(wR)} ${fmtSvgNum(hR)} 0 0 ${sweep} ${fmtSvgNum(endX)} ${fmtSvgNum(endY)}`
          );
          curX = endX;
          curY = endY;
        } else {
          const endRad = stRad + swRad;
          const endX = cx + wR * Math.cos(endRad);
          const endY = cy + hR * Math.sin(endRad);
          const largeArc = Math.abs(swAng) >= 180 * 60000 ? 1 : 0;
          dSegments.push(
            `A ${fmtSvgNum(wR)} ${fmtSvgNum(hR)} 0 ${largeArc} ${sweep} ${fmtSvgNum(endX)} ${fmtSvgNum(endY)}`
          );
          curX = endX;
          curY = endY;
        }
      } else if (name === 'close') {
        dSegments.push('Z');
        curX = startX;
        curY = startY;
      }
    }
  }

  if (dSegments.length === 0) return undefined;
  return {
    d: dSegments.join(' '),
    viewBoxW: wPt,
    viewBoxH: hPt,
  };
}

function readSrcRect(blipFill: Element | null): ParsedSrcRect | undefined {
  if (!blipFill) return undefined;
  const srcRect = getDirectChild(blipFill, 'srcRect');
  if (!srcRect) return undefined;
  const l = Number(srcRect.getAttribute('l') || 0) / 100000;
  const t = Number(srcRect.getAttribute('t') || 0) / 100000;
  const r = Number(srcRect.getAttribute('r') || 0) / 100000;
  const b = Number(srcRect.getAttribute('b') || 0) / 100000;
  if (l === 0 && t === 0 && r === 0 && b === 0) return undefined;
  return { l, t, r, b };
}

function parseRawXfrm(parent: Element | null): {
  x: number;
  y: number;
  cx: number;
  cy: number;
  chX?: number;
  chY?: number;
  chCx?: number;
  chCy?: number;
  rotDeg?: number;
  flipH?: boolean;
  flipV?: boolean;
} | null {
  if (!parent) return null;
  const xfrm = getDirectChild(parent, 'xfrm') || getElementsByLocalName(parent, 'xfrm')[0];
  if (!xfrm) return null;
  const off = getDirectChild(xfrm, 'off');
  const ext = getDirectChild(xfrm, 'ext');
  if (!off || !ext) return null;

  const x = Number(off.getAttribute('x') || 0);
  const y = Number(off.getAttribute('y') || 0);
  const cx = Number(ext.getAttribute('cx') || 0);
  const cy = Number(ext.getAttribute('cy') || 0);

  const chOff = getDirectChild(xfrm, 'chOff');
  const chExt = getDirectChild(xfrm, 'chExt');
  const rotAttr = xfrm.getAttribute('rot');
  const rotDeg = rotAttr ? Number(rotAttr) / 60000 : undefined;
  const flipH = xfrm.getAttribute('flipH') === '1' || xfrm.getAttribute('flipH') === 'true';
  const flipV = xfrm.getAttribute('flipV') === '1' || xfrm.getAttribute('flipV') === 'true';

  return {
    x,
    y,
    cx,
    cy,
    chX: chOff ? Number(chOff.getAttribute('x') || 0) : undefined,
    chY: chOff ? Number(chOff.getAttribute('y') || 0) : undefined,
    chCx: chExt ? Number(chExt.getAttribute('cx') || 0) : undefined,
    chCy: chExt ? Number(chExt.getAttribute('cy') || 0) : undefined,
    rotDeg,
    flipH: flipH || undefined,
    flipV: flipV || undefined,
  };
}

function createRootMapper(deckWidth: number, deckHeight: number): CoordMapper {
  return {
    mapRect: (x, y, cx, cy) => ({
      xPct: (x / deckWidth) * 100,
      yPct: (y / deckHeight) * 100,
      wPct: (cx / deckWidth) * 100,
      hPct: (cy / deckHeight) * 100,
    }),
    scaleX: 1,
    scaleY: 1,
  };
}

function composeGroupMapper(parentMapper: CoordMapper, grpSpPr: Element | null): CoordMapper {
  const xf = parseRawXfrm(grpSpPr);
  if (!xf || !xf.cx || !xf.cy || !xf.chCx || !xf.chCy) {
    return parentMapper;
  }

  const chX = xf.chX || 0;
  const chY = xf.chY || 0;
  const sx = xf.cx / xf.chCx;
  const sy = xf.cy / xf.chCy;

  return {
    mapRect: (x, y, cx, cy) => {
      const gx = xf.x + (x - chX) * sx;
      const gy = xf.y + (y - chY) * sy;
      const gcx = cx * sx;
      const gcy = cy * sy;
      return parentMapper.mapRect(gx, gy, gcx, gcy);
    },
    scaleX: parentMapper.scaleX * sx,
    scaleY: parentMapper.scaleY * sy,
  };
}

function readBlipEmbedId(container: Element | null): string | null {
  if (!container) return null;
  const blip = getElementsByLocalName(container, 'blip')[0];
  if (!blip) return null;
  return (
    blip.getAttribute('r:embed') ||
    blip.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'embed')
  );
}

function getMimeFromExt(path: string): string {
  const ext = path.toLowerCase().split('.').pop();
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'svg':
      return 'image/svg+xml';
    case 'bmp':
      return 'image/bmp';
    default:
      return 'application/octet-stream';
  }
}

function readSpacingPt(node: Element | null): number | undefined {
  if (!node) return undefined;
  const spcPts = getDirectChild(node, 'spcPts');
  if (spcPts) {
    const val = Number(spcPts.getAttribute('val'));
    if (Number.isFinite(val)) return val / 100;
  }
  return undefined;
}

function parseParagraphs(
  txBody: Element,
  theme: ThemeData,
  baseFontScale: number,
  googleFontsUsed: Set<string>
): ParsedParagraph[] {
  const paragraphs: ParsedParagraph[] = [];
  const bodyPr = getDirectChild(txBody, 'bodyPr');
  const normAutofit = bodyPr ? getDirectChild(bodyPr, 'normAutofit') : null;
  const autofitScale = normAutofit?.getAttribute('fontScale')
    ? Number(normAutofit.getAttribute('fontScale')) / 100000
    : 1;
  const lnSpcReduction = normAutofit?.getAttribute('lnSpcReduction')
    ? Number(normAutofit.getAttribute('lnSpcReduction')) / 100000
    : 0;

  const fontScale = baseFontScale * (Number.isFinite(autofitScale) && autofitScale > 0 ? autofitScale : 1);

  const lstStyle = getDirectChild(txBody, 'lstStyle');
  const lvl1pPr = lstStyle ? getDirectChild(lstStyle, 'lvl1pPr') : null;
  const lstDefRPr = lvl1pPr ? getDirectChild(lvl1pPr, 'defRPr') : null;
  const lstTypeface = lstDefRPr
    ? getDirectChild(lstDefRPr, 'latin')?.getAttribute('typeface') || undefined
    : undefined;
  const lstSz = lstDefRPr?.getAttribute('sz')
    ? (Number(lstDefRPr.getAttribute('sz')) / 100) * fontScale
    : undefined;
  const lstColor = lstDefRPr
    ? readColorFromFill(getDirectChild(lstDefRPr, 'solidFill'), theme.colors)
    : undefined;

  const pNodes = getDirectChildren(txBody, 'p');

  for (const p of pNodes) {
    const pPr = getDirectChild(p, 'pPr');
    const algnAttr = pPr?.getAttribute('algn');
    let align: ParsedParagraph['align'] = 'left';
    if (algnAttr === 'ctr') align = 'center';
    else if (algnAttr === 'r') align = 'right';
    else if (algnAttr === 'just') align = 'justify';

    const hasBuChar = pPr ? !!getDirectChild(pPr, 'buChar') || !!getDirectChild(pPr, 'buAutoNum') : false;

    const lnSpc = pPr ? getDirectChild(pPr, 'lnSpc') : null;
    let lineHeightMult: number | undefined;
    let lineHeightPt: number | undefined;
    if (lnSpc) {
      const spcPct = getDirectChild(lnSpc, 'spcPct');
      const spcPts = getDirectChild(lnSpc, 'spcPts');
      if (spcPct) {
        const val = Number(spcPct.getAttribute('val'));
        if (Number.isFinite(val) && val > 0) {
          lineHeightMult = Math.max(0.8, val / 100000 - lnSpcReduction);
        }
      } else if (spcPts) {
        const val = Number(spcPts.getAttribute('val'));
        if (Number.isFinite(val) && val > 0) {
          lineHeightPt = (val / 100) * fontScale;
        }
      }
    }

    const spaceBeforePt = readSpacingPt(pPr ? getDirectChild(pPr, 'spcBef') : null);
    const spaceAfterPt = readSpacingPt(pPr ? getDirectChild(pPr, 'spcAft') : null);

    const defRPr = pPr ? getDirectChild(pPr, 'defRPr') : null;
    const defSzAttr = defRPr?.getAttribute('sz');
    const defFontSize = defSzAttr ? (Number(defSzAttr) / 100) * fontScale : lstSz;
    const defColor =
      (defRPr ? readColorFromFill(getDirectChild(defRPr, 'solidFill'), theme.colors) : undefined) || lstColor;
    const defTypeface =
      (defRPr ? getDirectChild(defRPr, 'latin')?.getAttribute('typeface') || undefined : undefined) ||
      lstTypeface ||
      theme.minorFont;

    const runs: ParsedTextRun[] = [];
    for (let i = 0; i < p.children.length; i += 1) {
      const child = p.children[i];
      if (child.localName === 'r' || child.localName === 'fld') {
        const t = getDirectChild(child, 't');
        const text = t?.textContent || '';
        if (!text) continue;
        const rPr = getDirectChild(child, 'rPr');
        const bold = rPr?.getAttribute('b') === '1' || rPr?.getAttribute('b') === 'true';
        const italic = rPr?.getAttribute('i') === '1' || rPr?.getAttribute('i') === 'true';
        const uAttr = rPr?.getAttribute('u');
        const underline = !!uAttr && uAttr !== 'none';
        const strikeAttr = rPr?.getAttribute('strike');
        const strike = !!strikeAttr && strikeAttr !== 'noStrike';
        const uppercase = rPr?.getAttribute('cap') === 'all';
        const spcAttr = rPr?.getAttribute('spc');
        const letterSpacingPt = spcAttr ? (Number(spcAttr) / 100) * fontScale : undefined;

        const szAttr = rPr?.getAttribute('sz');
        const fontSizePt = szAttr ? (Number(szAttr) / 100) * fontScale : defFontSize;
        const solidFill = rPr ? getDirectChild(rPr, 'solidFill') : null;
        const color = readColorFromFill(solidFill, theme.colors) || defColor;

        const runTypeface =
          (rPr ? getDirectChild(rPr, 'latin')?.getAttribute('typeface') || undefined : undefined) ||
          defTypeface;
        const { fontFamily, impliedWeight } = resolveFontSpec(runTypeface, theme, googleFontsUsed);
        const fontWeight = bold
          ? Math.max(700, impliedWeight || 700)
          : impliedWeight || 400;

        runs.push({
          text,
          bold,
          italic,
          underline: underline || undefined,
          strike: strike || undefined,
          uppercase: uppercase || undefined,
          color,
          fontSizePt,
          fontFamily,
          fontWeight,
          letterSpacingPt,
        });
      } else if (child.localName === 'br') {
        runs.push({ text: '\n' });
      }
    }

    if (runs.length > 0) {
      paragraphs.push({
        runs,
        align,
        isBullet: hasBuChar,
        lineHeightMult,
        lineHeightPt,
        spaceBeforePt,
        spaceAfterPt,
      });
    }
  }

  return paragraphs;
}

function parseBodyInsetsPt(txBody: Element | null, scaleX: number, scaleY: number): ParsedInsetsPt {
  const bodyPr = txBody ? getDirectChild(txBody, 'bodyPr') : null;
  if (!bodyPr) {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const lAttr = bodyPr.getAttribute('lIns');
  const rAttr = bodyPr.getAttribute('rIns');
  const tAttr = bodyPr.getAttribute('tIns');
  const bAttr = bodyPr.getAttribute('bIns');

  // OOXML defaults when attribute is omitted: lIns/rIns = 91440 EMU (7.2pt), tIns/bIns = 45720 EMU (3.6pt)
  const left = ((lAttr !== null ? Number(lAttr) : 91440) / EMU_PER_PT) * scaleX;
  const right = ((rAttr !== null ? Number(rAttr) : 91440) / EMU_PER_PT) * scaleX;
  const top = ((tAttr !== null ? Number(tAttr) : 45720) / EMU_PER_PT) * scaleY;
  const bottom = ((bAttr !== null ? Number(bAttr) : 45720) / EMU_PER_PT) * scaleY;

  return {
    top: Number.isFinite(top) ? Math.max(0, top) : 0,
    right: Number.isFinite(right) ? Math.max(0, right) : 0,
    bottom: Number.isFinite(bottom) ? Math.max(0, bottom) : 0,
    left: Number.isFinite(left) ? Math.max(0, left) : 0,
  };
}

function extractNotesText(notesXml: string): string {
  const doc = parseXml(notesXml);
  const spList = getElementsByLocalName(doc, 'sp');
  const lines: string[] = [];
  for (const sp of spList) {
    const ph = getElementsByLocalName(sp, 'ph')[0];
    const phType = ph?.getAttribute('type');
    if (phType === 'sldNum' || phType === 'hdr' || phType === 'ftr' || phType === 'dt') continue;
    const tNodes = getElementsByLocalName(sp, 't');
    const txt = tNodes.map((n) => n.textContent || '').join('').trim();
    if (txt) lines.push(txt);
  }
  return lines.join('\n');
}

export function revokeParsedDeckUrls(deck: ParsedPptxDeck | null): void {
  if (!deck) return;
  for (const url of deck.objectUrls) {
    URL.revokeObjectURL(url);
  }
}

export async function parsePptxBlob(blob: Blob): Promise<ParsedPptxDeck> {
  const zip = await JSZip.loadAsync(blob);
  const objectUrls: string[] = [];
  const imageUrlCache = new Map<string, string>();
  const googleFontsUsed = new Set<string>();

  const loadZipImageUrl = async (zipPath: string): Promise<string | undefined> => {
    if (imageUrlCache.has(zipPath)) return imageUrlCache.get(zipPath);
    const imgFile = zip.file(zipPath);
    if (!imgFile) return undefined;
    const rawBuffer = await imgFile.async('arraybuffer');
    const imgBlob = new Blob([rawBuffer], { type: getMimeFromExt(zipPath) });
    const src = URL.createObjectURL(imgBlob);
    imageUrlCache.set(zipPath, src);
    objectUrls.push(src);
    return src;
  };

  let theme: ThemeData = { colors: new Map<string, string>() };
  const themeFile = zip.file('ppt/theme/theme1.xml');
  if (themeFile) {
    theme = extractThemeData(await themeFile.async('text'));
  }

  let widthEmu = DEFAULT_WIDTH_EMU;
  let heightEmu = DEFAULT_HEIGHT_EMU;
  let orderedSlidePaths: string[] = [];

  const presFile = zip.file('ppt/presentation.xml');
  const presRelsFile = zip.file('ppt/_rels/presentation.xml.rels');

  if (presFile) {
    const presDoc = parseXml(await presFile.async('text'));
    const sldSz = getElementsByLocalName(presDoc, 'sldSz')[0];
    if (sldSz) {
      const cx = Number(sldSz.getAttribute('cx'));
      const cy = Number(sldSz.getAttribute('cy'));
      if (cx > 0 && cy > 0) {
        widthEmu = cx;
        heightEmu = cy;
      }
    }

    if (presRelsFile) {
      const presRels = extractRels(await presRelsFile.async('text'));
      const sldIds = getElementsByLocalName(presDoc, 'sldId');
      for (const sldId of sldIds) {
        const rId =
          sldId.getAttribute('r:id') ||
          sldId.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        if (!rId) continue;
        const target = presRels.get(rId);
        if (target) {
          const fullPath = normalizeZipPath('ppt', target);
          if (zip.file(fullPath)) orderedSlidePaths.push(fullPath);
        }
      }
    }
  }

  if (orderedSlidePaths.length === 0) {
    orderedSlidePaths = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)/)?.[1] || 0);
        const nb = Number(b.match(/slide(\d+)/)?.[1] || 0);
        return na - nb;
      });
  }

  const widthPt = widthEmu / EMU_PER_PT;
  const heightPt = heightEmu / EMU_PER_PT;
  const rootMapper = createRootMapper(widthEmu, heightEmu);
  const slides: ParsedSlide[] = [];

  for (let idx = 0; idx < orderedSlidePaths.length; idx += 1) {
    const slidePath = orderedSlidePaths[idx];
    const slideFile = zip.file(slidePath);
    if (!slideFile) continue;

    const slideXml = await slideFile.async('text');
    const slideDoc = parseXml(slideXml);

    const slideBaseName = slidePath.split('/').pop() || '';
    const relsPath = `ppt/slides/_rels/${slideBaseName}.rels`;
    const relsFile = zip.file(relsPath);
    const rels = relsFile ? extractRels(await relsFile.async('text')) : new Map<string, string>();

    let backgroundColor = '#FFFFFF';
    let backgroundImageSrc: string | undefined;
    const bgNode = getElementsByLocalName(slideDoc, 'bg')[0];
    if (bgNode) {
      const bgPr = getDirectChild(bgNode, 'bgPr');
      if (bgPr) {
        const bgBlipId = readBlipEmbedId(getDirectChild(bgPr, 'blipFill'));
        if (bgBlipId && rels.has(bgBlipId)) {
          const imgPath = normalizeZipPath('ppt/slides', rels.get(bgBlipId)!);
          backgroundImageSrc = await loadZipImageUrl(imgPath);
        }
        const solidFill = getDirectChild(bgPr, 'solidFill');
        const hex = readColorFromFill(solidFill, theme.colors);
        if (hex) backgroundColor = hex;
      }
    }

    const elements: ParsedSlideElement[] = [];
    let elemCounter = 0;

    const resolveRelImage = async (embedId: string | null): Promise<string | undefined> => {
      if (!embedId) return undefined;
      const target = rels.get(embedId);
      if (!target) return undefined;
      const imgPath = normalizeZipPath('ppt/slides', target);
      return loadZipImageUrl(imgPath);
    };

    const walkTree = async (container: Element, mapper: CoordMapper) => {
      for (let i = 0; i < container.children.length; i += 1) {
        const node = container.children[i];

        if (node.localName === 'grpSp') {
          const grpSpPr = getDirectChild(node, 'grpSpPr');
          const childMapper = composeGroupMapper(mapper, grpSpPr);
          await walkTree(node, childMapper);
          continue;
        }

        if (node.localName === 'sp') {
          const spPr = getDirectChild(node, 'spPr');
          const txBody = getDirectChild(node, 'txBody');
          const rawXf = parseRawXfrm(spPr);
          if (!rawXf || rawXf.cx <= 0 || rawXf.cy <= 0) continue;

          const box = mapper.mapRect(rawXf.x, rawXf.y, rawXf.cx, rawXf.cy);
          const wPt = (box.wPct / 100) * widthPt;
          const hPt = (box.hPct / 100) * heightPt;
          const fontScale = Math.max(0.25, Math.min(2, (mapper.scaleX + mapper.scaleY) / 2));
          const paragraphs = txBody ? parseParagraphs(txBody, theme, fontScale, googleFontsUsed) : [];

          const fillNode = spPr ? getDirectChild(spPr, 'solidFill') : null;
          const noFill = spPr ? !!getDirectChild(spPr, 'noFill') : false;
          let fillColor = noFill ? undefined : readColorFromFill(fillNode, theme.colors);
          let bgImageSrc: string | undefined;
          let srcRect: ParsedSrcRect | undefined;
          const shapeBlipFill = spPr ? getDirectChild(spPr, 'blipFill') : null;
          if (shapeBlipFill) {
            bgImageSrc = await resolveRelImage(readBlipEmbedId(shapeBlipFill));
            srcRect = readSrcRect(shapeBlipFill);
          }

          if (!fillColor && !noFill && !bgImageSrc) {
            const nvSpPr = getDirectChild(node, 'nvSpPr');
            const cNvSpPr = nvSpPr ? getDirectChild(nvSpPr, 'cNvSpPr') : null;
            const isTextBox = cNvSpPr?.getAttribute('txBox') === '1';
            if (!isTextBox) {
              const styleNode = getDirectChild(node, 'style');
              const fillRef = styleNode ? getDirectChild(styleNode, 'fillRef') : null;
              if (fillRef && fillRef.getAttribute('idx') !== '0') {
                fillColor = readColorFromFill(fillRef, theme.colors);
              }
            }
          }

          const lnNode = spPr ? getDirectChild(spPr, 'ln') : null;
          const lnNoFill = lnNode ? !!getDirectChild(lnNode, 'noFill') : false;
          const lnFill = lnNode ? getDirectChild(lnNode, 'solidFill') : null;
          const borderColor = lnNoFill ? undefined : readColorFromFill(lnFill, theme.colors);
          const lnWidthEmu = lnNode ? Number(lnNode.getAttribute('w') || 0) : 0;
          const borderWidthPt = borderColor
            ? lnWidthEmu > 0
              ? Math.max(0.5, (lnWidthEmu / EMU_PER_PT) * fontScale)
              : 0.75
            : undefined;

          const customPath = parseCustGeomToSvgPath(spPr, wPt, hPt, rawXf.cx, rawXf.cy);
          const borderRadius = customPath
            ? undefined
            : getBorderRadiusFromGeom(spPr, hPt, wPt, widthPt);

          if (paragraphs.length > 0 || fillColor || borderColor || bgImageSrc) {
            const bodyPr = txBody ? getDirectChild(txBody, 'bodyPr') : null;
            const anchor = bodyPr?.getAttribute('anchor');
            const verticalAlign = anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';
            const insetsPt = parseBodyInsetsPt(txBody, mapper.scaleX, mapper.scaleY);

            elements.push({
              kind: 'shape',
              id: `s${idx + 1}-sh-${elemCounter++}`,
              ...box,
              wPt,
              hPt,
              fillColor,
              bgImageSrc,
              srcRect,
              borderColor,
              borderWidthPt,
              borderRadius,
              customPath,
              rotationDeg: rawXf.rotDeg,
              flipH: rawXf.flipH,
              flipV: rawXf.flipV,
              verticalAlign,
              insetsPt,
              paragraphs,
            });
          }
          continue;
        }

        if (node.localName === 'pic') {
          const spPr = getDirectChild(node, 'spPr');
          const rawXf = parseRawXfrm(spPr);
          if (!rawXf || rawXf.cx <= 0 || rawXf.cy <= 0) continue;

          const box = mapper.mapRect(rawXf.x, rawXf.y, rawXf.cx, rawXf.cy);
          const wPt = (box.wPct / 100) * widthPt;
          const hPt = (box.hPct / 100) * heightPt;
          const fontScale = Math.max(0.25, Math.min(2, (mapper.scaleX + mapper.scaleY) / 2));
          const blipFill = getDirectChild(node, 'blipFill');
          const src = await resolveRelImage(readBlipEmbedId(blipFill || node));
          const srcRect = readSrcRect(blipFill);

          if (src) {
            const lnNode = spPr ? getDirectChild(spPr, 'ln') : null;
            const lnNoFill = lnNode ? !!getDirectChild(lnNode, 'noFill') : false;
            const borderColor = lnNoFill
              ? undefined
              : readColorFromFill(lnNode ? getDirectChild(lnNode, 'solidFill') : null, theme.colors);
            const lnWidthEmu = lnNode ? Number(lnNode.getAttribute('w') || 0) : 0;
            const borderWidthPt = borderColor
              ? lnWidthEmu > 0
                ? Math.max(0.5, (lnWidthEmu / EMU_PER_PT) * fontScale)
                : 0.75
              : undefined;

            const customPath = parseCustGeomToSvgPath(spPr, wPt, hPt, rawXf.cx, rawXf.cy);
            const borderRadius = customPath
              ? undefined
              : getBorderRadiusFromGeom(spPr, hPt, wPt, widthPt);

            elements.push({
              kind: 'image',
              id: `s${idx + 1}-img-${elemCounter++}`,
              ...box,
              wPt,
              hPt,
              src,
              alt: `Gambar slide ${idx + 1}`,
              srcRect,
              borderRadius,
              customPath,
              borderColor,
              borderWidthPt,
              rotationDeg: rawXf.rotDeg,
              flipH: rawXf.flipH,
              flipV: rawXf.flipV,
            });
          }
          continue;
        }

        if (node.localName === 'graphicFrame') {
          const tbl = getElementsByLocalName(node, 'tbl')[0];
          const rawXf = parseRawXfrm(node);
          if (tbl && rawXf && rawXf.cx > 0 && rawXf.cy > 0) {
            const box = mapper.mapRect(rawXf.x, rawXf.y, rawXf.cx, rawXf.cy);
            const rows: string[][] = [];
            const trList = getDirectChildren(tbl, 'tr');
            for (const tr of trList) {
              const rowCells: string[] = [];
              const tcList = getDirectChildren(tr, 'tc');
              for (const tc of tcList) {
                const tNodes = getElementsByLocalName(tc, 't');
                rowCells.push(tNodes.map((n) => n.textContent || '').join(' ').trim());
              }
              rows.push(rowCells);
            }
            if (rows.length > 0) {
              elements.push({
                kind: 'table',
                id: `s${idx + 1}-tbl-${elemCounter++}`,
                ...box,
                rows,
              });
            }
          }
        }
      }
    };

    const spTree = getElementsByLocalName(slideDoc, 'spTree')[0];
    if (spTree) {
      await walkTree(spTree, rootMapper);
    }

    let notes: string | undefined;
    for (const [, target] of rels.entries()) {
      if (target.toLowerCase().includes('notesslide')) {
        const notesPath = normalizeZipPath('ppt/slides', target);
        const notesFile = zip.file(notesPath);
        if (notesFile) {
          const parsedNotes = extractNotesText(await notesFile.async('text'));
          if (parsedNotes) notes = parsedNotes;
        }
      }
    }

    const textParts: string[] = [];
    for (const el of elements) {
      if (el.kind === 'shape') {
        for (const p of el.paragraphs) {
          const line = p.runs.map((r) => r.text).join('').trim();
          if (line) textParts.push(line);
        }
      }
    }

    slides.push({
      index: idx + 1,
      title: textParts[0] || `Slide ${idx + 1}`,
      backgroundColor,
      backgroundImageSrc,
      elements,
      notes,
      plainText: textParts.join('\n'),
    });
  }

  return {
    slideCount: slides.length,
    widthEmu,
    heightEmu,
    widthPt,
    aspectRatio: widthEmu / heightEmu,
    slides,
    googleFonts: Array.from(googleFontsUsed),
    objectUrls,
  };
}
