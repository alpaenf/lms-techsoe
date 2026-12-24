import React, { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { renderAsync } from 'docx-preview';
import {
  FileText,
  Download,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { FileAttachment } from '../../types';
import { getFileExtension } from '../../utils/media';
import { getUploadedFileBlob, triggerAttachmentDownload } from '../../utils/fileStorage';
import { cn } from '../../utils/cn';

interface DocxDocumentViewerProps {
  attachment: FileAttachment;
  className?: string;
  compact?: boolean;
}

const DOCX_SCOPED_CSS = `
.lms-docx-host .lms-docx-page-wrapper {
  background: transparent !important;
  padding: 0 !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  gap: 16px !important;
}
.lms-docx-host section.lms-docx-page {
  background: #ffffff !important;
  box-shadow: 0 4px 18px rgba(15, 23, 42, 0.16) !important;
  border-radius: 2px !important;
  margin: 0 !important;
  flex-shrink: 0 !important;
  color: #0f172a;
}
.lms-docx-host table {
  border-collapse: collapse;
}
.lms-docx-host img {
  max-width: 100%;
}
`;

export const DocxDocumentViewer: React.FC<DocxDocumentViewerProps> = ({
  attachment,
  className = '',
  compact = false,
}) => {
  const [loadedBlob, setLoadedBlob] = useState<Blob | null>(null);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zoomFactor, setZoomFactor] = useState(1);
  const [fitScale, setFitScale] = useState(1);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 794, h: 1123 });

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const styleRef = useRef<HTMLDivElement | null>(null);

  const ext = getFileExtension(attachment.name);
  const isLegacyDoc = ext === 'doc';

  // Step 1: Load binary blob once per attachment
  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setLoadedBlob(null);
    setPageCount(0);
    setZoomFactor(1);

    if (isLegacyDoc) {
      setLoading(false);
      setErrorMsg(
        'Format .doc lama (Word 97-2003) tidak dapat dirender langsung di browser. Simpan ulang sebagai .docx atau .pdf agar dokumen tampil bergaya pratinjau halaman tanpa unduh.'
      );
      return;
    }

    getUploadedFileBlob(attachment.storageKey, attachment.url)
      .then((blob) => {
        if (!active) return;
        if (!blob) {
          setErrorMsg(
            'Berkas contoh bawaan tidak memiliki isi dokumen fisik. Unggah file .docx asli untuk melihat pratinjau halaman dokumen.'
          );
        } else {
          setLoadedBlob(blob);
        }
      })
      .catch(() => {
        if (active) {
          setErrorMsg('Gagal memuat file dokumen Word.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [attachment.storageKey, attachment.url, attachment.name, isLegacyDoc]);

  // Step 2: Render DOCX into A4-like pages (also re-runs cleanly when toggling portal fullscreen)
  useEffect(() => {
    if (!loadedBlob) return;
    const bodyEl = bodyRef.current;
    const styleEl = styleRef.current;
    if (!bodyEl || !styleEl) return;

    let active = true;
    setRendering(true);
    setErrorMsg(null);
    bodyEl.innerHTML = '';
    styleEl.innerHTML = '';

    renderAsync(loadedBlob, bodyEl, styleEl, {
      className: 'lms-docx-page',
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      ignoreFonts: false,
      breakPages: true,
      ignoreLastRenderedPageBreak: false,
      experimental: false,
      trimXmlDeclaration: true,
      useBase64URL: false,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
    })
      .then(() => {
        if (!active) return;
        const sections = bodyEl.querySelectorAll('section.lms-docx-page');
        setPageCount(sections.length || 1);

        const firstSec = sections[0] as HTMLElement | undefined;
        const measuredW = firstSec?.offsetWidth || bodyEl.scrollWidth || 794;
        const measuredH = bodyEl.scrollHeight || firstSec?.offsetHeight || 1123;
        setNaturalSize({ w: measuredW, h: measuredH });
      })
      .catch(() => {
        if (active) {
          setErrorMsg(
            'Gagal mengurai isi dokumen .docx. Pastikan file tidak rusak atau terkunci password.'
          );
        }
      })
      .finally(() => {
        if (active) setRendering(false);
      });

    return () => {
      active = false;
    };
  }, [loadedBlob, isFullscreen]);

  // Step 3: Auto fit-to-width + track dynamic height changes (images/fonts)
  useEffect(() => {
    const viewport = viewportRef.current;
    const bodyEl = bodyRef.current;
    if (!viewport || !bodyEl || !loadedBlob) return;

    const recompute = () => {
      const style = window.getComputedStyle(viewport);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const availW = Math.max(200, viewport.clientWidth - padX);

      const firstSec = bodyEl.querySelector('section.lms-docx-page') as HTMLElement | null;
      const measuredW = firstSec?.offsetWidth || bodyEl.scrollWidth || naturalSize.w || 794;
      const measuredH = bodyEl.scrollHeight || naturalSize.h || 1123;

      if (measuredW > 0 && measuredH > 0) {
        setNaturalSize((prev) =>
          Math.abs(prev.w - measuredW) > 1 || Math.abs(prev.h - measuredH) > 1
            ? { w: measuredW, h: measuredH }
            : prev
        );
        setFitScale(Math.min(1, availW / measuredW));
      }
    };

    recompute();
    const observer = new ResizeObserver(recompute);
    observer.observe(viewport);
    observer.observe(bodyEl);
    window.addEventListener('resize', recompute);
    window.addEventListener('orientationchange', recompute);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', recompute);
      window.removeEventListener('orientationchange', recompute);
    };
  }, [loadedBlob, isFullscreen, rendering]);

  // Lock background scroll & Escape key in fullscreen mode
  useEffect(() => {
    if (!isFullscreen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen]);

  const handleZoomIn = useCallback(() => {
    setZoomFactor((z) => Math.min(2, Number((z + 0.15).toFixed(2))));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoomFactor((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))));
  }, []);

  const handleZoomReset = useCallback(() => {
    setZoomFactor(1);
  }, []);

  if (loading) {
    return (
      <div className={cn('rounded-xl border border-slate-200 bg-slate-50 p-10 text-center space-y-2', className)}>
        <Loader2 className="w-6 h-6 text-[#142B50] animate-spin mx-auto" aria-hidden="true" />
        <p className="text-xs font-semibold text-slate-700">Memuat pratinjau dokumen Word...</p>
        <p className="text-[11px] text-slate-400">{attachment.name}</p>
      </div>
    );
  }

  if (errorMsg || !loadedBlob) {
    return (
      <div className={cn('rounded-xl border border-slate-200 bg-slate-50 p-6 sm:p-8 text-center space-y-3', className)}>
        <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 mx-auto flex items-center justify-center">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="text-xs sm:text-sm font-bold text-slate-900">{attachment.name}</p>
        <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
          {errorMsg || 'Dokumen tidak tersedia untuk pratinjau.'}
        </p>
        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={() => triggerAttachmentDownload(attachment)}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unduh File Asli</span>
          </button>
        </div>
      </div>
    );
  }

  const effectiveScale = fitScale * zoomFactor;
  const scaledWidth = Math.ceil(naturalSize.w * effectiveScale);
  const scaledHeight = Math.ceil(naturalSize.h * effectiveScale);
  const displayZoomPct = Math.round(effectiveScale * 100);

  const viewerContent = (
    <div
      className={cn(
        'border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col',
        isFullscreen
          ? 'fixed inset-0 z-[150] m-0 rounded-none border-none bg-slate-900'
          : cn('rounded-xl', className)
      )}
    >
      <div ref={styleRef} aria-hidden="true" />
      <style>{DOCX_SCOPED_CSS}</style>

      {/* PDF-style Top Toolbar */}
      <div className="px-2.5 sm:px-4 py-2 bg-[#142B50] text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <FileText className="w-4 h-4 text-blue-200 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold truncate">
            {attachment.name}
          </span>
          {pageCount > 0 && (
            <span className="text-[11px] font-bold bg-white/15 px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
              {pageCount} Hal.
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Zoom Controls */}
          <div className="inline-flex items-center bg-white/10 rounded-lg p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomFactor <= 0.6}
              className="inline-flex items-center justify-center min-h-[32px] min-w-[32px] rounded-md text-white hover:bg-white/15 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Perkecil"
              aria-label="Perkecil tampilan dokumen"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleZoomReset}
              className="px-1.5 sm:px-2 min-h-[32px] text-[11px] font-semibold text-white hover:bg-white/15 rounded-md transition-colors cursor-pointer tabular-nums"
              title="Sesuaikan lebar layar"
              aria-label="Sesuaikan lebar dokumen ke layar"
            >
              {displayZoomPct}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomFactor >= 2}
              className="inline-flex items-center justify-center min-h-[32px] min-w-[32px] rounded-md text-white hover:bg-white/15 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              title="Perbesar"
              aria-label="Perbesar tampilan dokumen"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {zoomFactor !== 1 && (
            <button
              type="button"
              onClick={handleZoomReset}
              className="hidden sm:inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
              title="Reset zoom"
              aria-label="Reset zoom ke pas lebar"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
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
            className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
            title="Unduh file asli"
            aria-label="Unduh file dokumen Word asli"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* PDF-style Scrollable Document Viewport */}
      <div
        ref={viewportRef}
        className={cn(
          'relative overflow-auto overscroll-contain',
          isFullscreen
            ? 'flex-1 min-h-0 p-3 sm:p-6 bg-slate-800 pb-[max(1rem,env(safe-area-inset-bottom))]'
            : compact
            ? 'h-[62vh] p-2.5 sm:p-5 bg-slate-200/80'
            : 'max-h-[640px] min-h-[360px] p-2.5 sm:p-6 bg-slate-200/80'
        )}
      >
        {rendering && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-200/70 backdrop-blur-[1px]">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Loader2 className="w-4 h-4 text-[#142B50] animate-spin" aria-hidden="true" />
              <span>Menyusun halaman dokumen...</span>
            </div>
          </div>
        )}

        <div
          style={{
            width: `${scaledWidth}px`,
            height: `${scaledHeight}px`,
            margin: '0 auto',
          }}
        >
          <div
            className="lms-docx-host"
            style={{
              width: `${naturalSize.w}px`,
              transform: `scale(${effectiveScale})`,
              transformOrigin: 'top left',
            }}
          >
            <div ref={bodyRef} />
          </div>
        </div>
      </div>
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(viewerContent, document.body);
  }

  return viewerContent;
};
