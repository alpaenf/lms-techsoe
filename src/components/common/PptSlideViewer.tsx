import React, { useEffect, useState, useCallback, useId } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  StickyNote,
  AlertCircle,
  Loader2,
  Presentation,
} from 'lucide-react';
import { FileAttachment } from '../../types';
import { getFileExtension } from '../../utils/media';
import { getUploadedFileBlob, triggerAttachmentDownload } from '../../utils/fileStorage';
import {
  ParsedPptxDeck,
  ParsedSlide,
  ParsedSrcRect,
  parsePptxBlob,
  revokeParsedDeckUrls,
} from '../../utils/pptxParser';
import { cn } from '../../utils/cn';

interface PptSlideViewerProps {
  attachment: FileAttachment;
  className?: string;
}

const loadedGoogleFontFamilies = new Set<string>();

function ensureGoogleFontsLoaded(fonts: string[]): void {
  const missing = fonts.filter((f) => f && !loadedGoogleFontFamilies.has(f));
  if (missing.length === 0) return;

  const familiesQuery = missing
    .map((f) => `family=${encodeURIComponent(f)}:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700`)
    .join('&');

  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${familiesQuery}&display=swap`;
  document.head.appendChild(link);
  missing.forEach((f) => loadedGoogleFontFamilies.add(f));
}

function buildElementTransform(rotationDeg?: number, flipH?: boolean, flipV?: boolean): string | undefined {
  const parts: string[] = [];
  if (rotationDeg) parts.push(`rotate(${rotationDeg}deg)`);
  if (flipH || flipV) parts.push(`scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})`);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function computeSvgImagePlacement(
  viewBoxW: number,
  viewBoxH: number,
  srcRect?: ParsedSrcRect
): { x: number; y: number; width: number; height: number; preserveAspectRatio: string } {
  if (srcRect) {
    const visW = Math.max(0.01, 1 - srcRect.l - srcRect.r);
    const visH = Math.max(0.01, 1 - srcRect.t - srcRect.b);
    const width = viewBoxW / visW;
    const height = viewBoxH / visH;
    const x = -srcRect.l * width;
    const y = -srcRect.t * height;
    return { x, y, width, height, preserveAspectRatio: 'none' };
  }
  return { x: 0, y: 0, width: viewBoxW, height: viewBoxH, preserveAspectRatio: 'xMidYMid slice' };
}

const SlideCanvas: React.FC<{
  slide: ParsedSlide;
  aspectRatio: number;
  widthPt: number;
  compact?: boolean;
}> = ({ slide, aspectRatio, widthPt, compact = false }) => {
  const safeWidthPt = widthPt > 0 ? widthPt : 960;
  const rawCanvasId = useId();
  const canvasPrefix = rawCanvasId.replace(/[^a-zA-Z0-9_-]/g, '');

  const ptToCqw = (pt: number) => `${(pt / safeWidthPt) * 100}cqw`;

  return (
    <div
      className="relative w-full overflow-hidden rounded-lg border border-slate-200 shadow-xs"
      style={{
        aspectRatio: String(aspectRatio || 16 / 9),
        backgroundColor: slide.backgroundColor || '#FFFFFF',
        containerType: 'inline-size',
      }}
    >
      {/* Slide Background Image if present */}
      {slide.backgroundImageSrc && (
        <img
          src={slide.backgroundImageSrc}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      )}

      {slide.elements.length === 0 ? (
        <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-xs">
          Slide {slide.index} (tanpa teks atau gambar)
        </div>
      ) : (
        slide.elements.map((el) => {
          if (el.kind === 'image') {
            const transform = buildElementTransform(el.rotationDeg, el.flipH, el.flipV);

            if (el.customPath) {
              const clipId = `${canvasPrefix}-${el.id}-clip`;
              const imgPos = computeSvgImagePlacement(
                el.customPath.viewBoxW,
                el.customPath.viewBoxH,
                el.srcRect
              );

              return (
                <div
                  key={el.id}
                  className="absolute pointer-events-none"
                  style={{
                    left: `${el.xPct}%`,
                    top: `${el.yPct}%`,
                    width: `${el.wPct}%`,
                    height: `${el.hPct}%`,
                    transform,
                  }}
                >
                  <svg
                    className="w-full h-full overflow-visible block"
                    viewBox={`0 0 ${el.customPath.viewBoxW} ${el.customPath.viewBoxH}`}
                    preserveAspectRatio="none"
                    aria-label={el.alt}
                  >
                    <defs>
                      <clipPath id={clipId}>
                        <path d={el.customPath.d} />
                      </clipPath>
                    </defs>
                    <image
                      href={el.src}
                      x={imgPos.x}
                      y={imgPos.y}
                      width={imgPos.width}
                      height={imgPos.height}
                      preserveAspectRatio={imgPos.preserveAspectRatio}
                      clipPath={`url(#${clipId})`}
                    />
                    {el.borderColor && (
                      <path
                        d={el.customPath.d}
                        fill="none"
                        stroke={el.borderColor}
                        strokeWidth={el.borderWidthPt || 1}
                      />
                    )}
                  </svg>
                </div>
              );
            }

            const borderCss = el.borderColor
              ? `${compact ? '1px' : `max(0.75px, ${ptToCqw(el.borderWidthPt || 1)})`} solid ${el.borderColor}`
              : undefined;

            return (
              <div
                key={el.id}
                className="absolute overflow-hidden pointer-events-none"
                style={{
                  left: `${el.xPct}%`,
                  top: `${el.yPct}%`,
                  width: `${el.wPct}%`,
                  height: `${el.hPct}%`,
                  borderRadius: el.borderRadius,
                  border: borderCss,
                  transform,
                }}
              >
                <img
                  src={el.src}
                  alt={el.alt}
                  className="w-full h-full object-cover block"
                />
              </div>
            );
          }

          if (el.kind === 'table') {
            return (
              <div
                key={el.id}
                className="absolute overflow-hidden"
                style={{
                  left: `${el.xPct}%`,
                  top: `${el.yPct}%`,
                  width: `${el.wPct}%`,
                  height: `${el.hPct}%`,
                }}
              >
                <table className="w-full h-full border-collapse text-slate-800 bg-white/95">
                  <tbody>
                    {el.rows.map((row, rIdx) => (
                      <tr key={rIdx} className={rIdx === 0 ? 'bg-[#142B50] text-white font-semibold' : ''}>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className="border border-slate-300 px-1 py-0.5 align-middle"
                            style={{
                              fontSize: ptToCqw(11),
                              lineHeight: 1.2,
                            }}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }

          // Shape / Text element
          const justifyContent =
            el.verticalAlign === 'middle'
              ? 'center'
              : el.verticalAlign === 'bottom'
              ? 'flex-end'
              : 'flex-start';

          const transform = buildElementTransform(el.rotationDeg, el.flipH, el.flipV);
          const hasCustomPath = !!el.customPath;
          const shapeClipId = `${canvasPrefix}-${el.id}-sclip`;

          const padTop = el.insetsPt ? ptToCqw(el.insetsPt.top) : '0';
          const padRight = el.insetsPt ? ptToCqw(el.insetsPt.right) : '0';
          const padBottom = el.insetsPt ? ptToCqw(el.insetsPt.bottom) : '0';
          const padLeft = el.insetsPt ? ptToCqw(el.insetsPt.left) : '0';

          const cssBorder =
            !hasCustomPath && el.borderColor
              ? `${compact ? '1px' : `max(0.75px, ${ptToCqw(el.borderWidthPt || 1)})`} solid ${el.borderColor}`
              : undefined;

          return (
            <div
              key={el.id}
              className="absolute flex flex-col box-border"
              style={{
                left: `${el.xPct}%`,
                top: `${el.yPct}%`,
                width: `${el.wPct}%`,
                height: `${el.hPct}%`,
                backgroundColor: hasCustomPath ? 'transparent' : el.fillColor || 'transparent',
                backgroundImage: !hasCustomPath && el.bgImageSrc ? `url(${el.bgImageSrc})` : undefined,
                backgroundSize: !hasCustomPath && el.bgImageSrc ? 'cover' : undefined,
                backgroundPosition: !hasCustomPath && el.bgImageSrc ? 'center' : undefined,
                border: cssBorder,
                borderRadius: hasCustomPath ? undefined : el.borderRadius,
                transform,
                justifyContent,
                overflow: !hasCustomPath && el.bgImageSrc ? 'hidden' : 'visible',
                padding: el.paragraphs.length > 0 ? `${padTop} ${padRight} ${padBottom} ${padLeft}` : 0,
              }}
            >
              {/* Exact SVG vector background/clip/stroke for custGeom shapes */}
              {el.customPath && (
                <svg
                  className="absolute inset-0 w-full h-full overflow-visible pointer-events-none block"
                  viewBox={`0 0 ${el.customPath.viewBoxW} ${el.customPath.viewBoxH}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {el.bgImageSrc && (
                    <defs>
                      <clipPath id={shapeClipId}>
                        <path d={el.customPath.d} />
                      </clipPath>
                    </defs>
                  )}
                  {el.fillColor && <path d={el.customPath.d} fill={el.fillColor} />}
                  {el.bgImageSrc && (() => {
                    const imgPos = computeSvgImagePlacement(
                      el.customPath.viewBoxW,
                      el.customPath.viewBoxH,
                      el.srcRect
                    );
                    return (
                      <image
                        href={el.bgImageSrc}
                        x={imgPos.x}
                        y={imgPos.y}
                        width={imgPos.width}
                        height={imgPos.height}
                        preserveAspectRatio={imgPos.preserveAspectRatio}
                        clipPath={`url(#${shapeClipId})`}
                      />
                    );
                  })()}
                  {el.borderColor && (
                    <path
                      d={el.customPath.d}
                      fill="none"
                      stroke={el.borderColor}
                      strokeWidth={el.borderWidthPt || 1}
                    />
                  )}
                </svg>
              )}

              {/* Paragraph text layer: fontSize set on <p> to eliminate HTML 16px strut distortion */}
              {el.paragraphs.length > 0 && (
                <div className="relative z-10 w-full">
                  {el.paragraphs.map((p, pIdx) => {
                    const maxPt = p.runs.reduce((acc, r) => Math.max(acc, r.fontSizePt || 14), 0) || 14;
                    const resolvedLineHeight = p.lineHeightPt
                      ? ptToCqw(p.lineHeightPt)
                      : p.lineHeightMult
                      ? String(p.lineHeightMult)
                      : '1.12';

                    return (
                      <p
                        key={pIdx}
                        style={{
                          textAlign: p.align || 'left',
                          margin: 0,
                          marginTop: p.spaceBeforePt ? ptToCqw(p.spaceBeforePt) : 0,
                          marginBottom: p.spaceAfterPt ? ptToCqw(p.spaceAfterPt) : 0,
                          fontSize: ptToCqw(maxPt),
                          lineHeight: resolvedLineHeight,
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {p.isBullet && (
                          <span
                            style={{
                              marginRight: ptToCqw(4),
                              fontSize: ptToCqw(maxPt),
                            }}
                          >
                            •
                          </span>
                        )}
                        {p.runs.map((r, rIdx) => {
                          if (r.text === '\n') return <br key={rIdx} />;
                          const pt = r.fontSizePt || maxPt;
                          const decorations: string[] = [];
                          if (r.underline) decorations.push('underline');
                          if (r.strike) decorations.push('line-through');

                          return (
                            <span
                              key={rIdx}
                              style={{
                                fontFamily: r.fontFamily,
                                fontWeight: r.fontWeight || (r.bold ? 700 : 400),
                                fontStyle: r.italic ? 'italic' : 'normal',
                                color: r.color || '#1E293B',
                                fontSize: ptToCqw(pt),
                                letterSpacing: r.letterSpacingPt ? ptToCqw(r.letterSpacingPt) : undefined,
                                textTransform: r.uppercase ? 'uppercase' : undefined,
                                textDecoration: decorations.length > 0 ? decorations.join(' ') : undefined,
                              }}
                            >
                              {r.text}
                            </span>
                          );
                        })}
                      </p>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};

export const PptSlideViewer: React.FC<PptSlideViewerProps> = ({ attachment, className = '' }) => {
  const [deck, setDeck] = useState<ParsedPptxDeck | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const ext = getFileExtension(attachment.name);
  const isLegacyPpt = ext === 'ppt';

  useEffect(() => {
    let active = true;
    let parsedRef: ParsedPptxDeck | null = null;

    const loadDeck = async () => {
      setLoading(true);
      setErrorMsg(null);
      setCurrentIdx(0);

      if (isLegacyPpt) {
        setLoading(false);
        setErrorMsg(
          'Format .ppt lama (Office 97-2003) tidak dapat diurai per slide langsung di browser. Simpan ulang sebagai .pptx atau .pdf agar slide bisa ditampilkan langsung tanpa unduh.'
        );
        return;
      }

      try {
        const blob = await getUploadedFileBlob(attachment.storageKey, attachment.url);
        if (!blob) {
          if (active) {
            setErrorMsg(
              'Berkas contoh bawaan tidak memiliki isi slide fisik. Unggah file .pptx asli untuk melihat pratinjau per slide.'
            );
            setLoading(false);
          }
          return;
        }

        const parsed = await parsePptxBlob(blob);
        parsedRef = parsed;
        if (!active) {
          revokeParsedDeckUrls(parsed);
          return;
        }

        if (parsed.googleFonts.length > 0) {
          ensureGoogleFontsLoaded(parsed.googleFonts);
        }

        if (parsed.slideCount === 0) {
          setErrorMsg('File presentasi ini tidak memiliki slide yang dapat dibaca.');
        } else {
          setDeck(parsed);
        }
      } catch {
        if (active) {
          setErrorMsg(
            'Gagal membaca isi slide .pptx. Pastikan file tidak terkunci password atau rusak.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDeck();

    return () => {
      active = false;
      if (parsedRef) revokeParsedDeckUrls(parsedRef);
    };
  }, [attachment.storageKey, attachment.url, attachment.name, isLegacyPpt]);

  const goPrev = useCallback(() => {
    setCurrentIdx((idx) => Math.max(0, idx - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentIdx((idx) => (deck ? Math.min(deck.slideCount - 1, idx + 1) : idx));
  }, [deck]);

  // Keyboard navigation
  useEffect(() => {
    if (!deck) return;
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'Escape' && isFullscreen) setIsFullscreen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [deck, goPrev, goNext, isFullscreen]);

  if (loading) {
    return (
      <div className={cn('rounded-xl border border-slate-200 bg-slate-50 p-10 text-center space-y-2', className)}>
        <Loader2 className="w-6 h-6 text-[#142B50] animate-spin mx-auto" aria-hidden="true" />
        <p className="text-xs font-semibold text-slate-700">Memuat slide presentasi...</p>
        <p className="text-[11px] text-slate-400">{attachment.name}</p>
      </div>
    );
  }

  if (errorMsg || !deck) {
    return (
      <div className={cn('rounded-xl border border-slate-200 bg-slate-50 p-6 sm:p-8 text-center space-y-3', className)}>
        <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 mx-auto flex items-center justify-center">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="text-xs sm:text-sm font-bold text-slate-900">{attachment.name}</p>
        <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
          {errorMsg || 'Slide tidak tersedia untuk pratinjau.'}
        </p>
        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={() => triggerAttachmentDownload(attachment)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unduh File Asli</span>
          </button>
        </div>
      </div>
    );
  }

  const activeSlide = deck.slides[currentIdx];

  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col',
        isFullscreen ? 'fixed inset-0 z-[120] rounded-none border-none bg-slate-950' : className
      )}
    >
      {/* Top Viewer Toolbar */}
      <div className="px-3 sm:px-4 py-2.5 bg-[#142B50] text-white flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Presentation className="w-4 h-4 text-blue-200 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold truncate max-w-[180px] sm:max-w-xs">
            {attachment.name}
          </span>
          <span className="text-[11px] font-bold bg-white/15 px-2 py-0.5 rounded-md shrink-0">
            Slide {currentIdx + 1} / {deck.slideCount}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {activeSlide.notes && (
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer',
                showNotes ? 'bg-white text-[#142B50]' : 'bg-white/10 text-white hover:bg-white/20'
              )}
              title="Catatan pembicara"
            >
              <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Catatan</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Tampilkan layar penuh'}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => triggerAttachmentDownload(attachment)}
            className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
            title="Unduh file asli"
            aria-label="Unduh file presentasi asli"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Main Slide Stage */}
      <div
        className={cn(
          'relative flex items-center justify-center p-3 sm:p-5',
          isFullscreen ? 'flex-1 overflow-auto bg-slate-900' : 'bg-slate-100'
        )}
      >
        <div className={cn('w-full', isFullscreen ? 'max-w-6xl' : 'max-w-4xl')}>
          <SlideCanvas slide={activeSlide} aspectRatio={deck.aspectRatio} widthPt={deck.widthPt} />
        </div>
      </div>

      {/* Speaker Notes Drawer */}
      {showNotes && activeSlide.notes && (
        <div className="px-4 py-3 bg-amber-50 border-t border-amber-200 text-xs text-amber-950 shrink-0">
          <span className="font-bold block mb-0.5 text-[11px] uppercase tracking-wider text-amber-800">
            Catatan Slide {activeSlide.index}
          </span>
          <p className="whitespace-pre-line leading-relaxed">{activeSlide.notes}</p>
        </div>
      )}

      {/* Navigation & Thumbnail Strip */}
      <div
        className={cn(
          'px-3 sm:px-4 py-2.5 border-t flex flex-col gap-2.5 shrink-0',
          isFullscreen ? 'bg-[#0D1B33] border-white/10 text-white' : 'bg-white border-slate-200'
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={goPrev}
            disabled={currentIdx === 0}
            className={cn(
              'inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
              isFullscreen
                ? 'border-white/20 text-white hover:bg-white/10'
                : 'border-slate-300 text-slate-700 bg-white hover:bg-slate-100'
            )}
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Sebelumnya</span>
          </button>

          <span className={cn('text-xs font-semibold', isFullscreen ? 'text-blue-200' : 'text-slate-600')}>
            Slide {currentIdx + 1} dari {deck.slideCount}
          </span>

          <button
            type="button"
            onClick={goNext}
            disabled={currentIdx >= deck.slideCount - 1}
            className={cn(
              'inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed',
              isFullscreen
                ? 'bg-white text-[#142B50] hover:bg-slate-100'
                : 'bg-[#142B50] text-white hover:bg-[#1e3d70]'
            )}
          >
            <span>Berikutnya</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Clickable Slide Thumbnails */}
        {deck.slideCount > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {deck.slides.map((s, idx) => (
              <button
                key={s.index}
                type="button"
                onClick={() => setCurrentIdx(idx)}
                aria-label={`Buka slide ${s.index}`}
                className={cn(
                  'shrink-0 w-24 sm:w-28 rounded-lg p-0.5 transition-all cursor-pointer text-left',
                  idx === currentIdx
                    ? 'ring-2 ring-[#142B50] bg-[#EAF0F8]'
                    : 'opacity-70 hover:opacity-100 border border-slate-200'
                )}
              >
                <SlideCanvas slide={s} aspectRatio={deck.aspectRatio} widthPt={deck.widthPt} compact />
                <span
                  className={cn(
                    'block text-[10px] font-semibold text-center py-0.5 truncate',
                    isFullscreen ? 'text-blue-100' : 'text-slate-600'
                  )}
                >
                  {s.index}. {s.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
