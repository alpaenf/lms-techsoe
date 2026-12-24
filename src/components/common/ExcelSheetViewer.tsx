import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  FileSpreadsheet,
  Download,
  Maximize2,
  Minimize2,
  Search,
  X,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { FileAttachment } from '../../types';
import { getFileExtension } from '../../utils/media';
import { getUploadedFileBlob, triggerAttachmentDownload } from '../../utils/fileStorage';
import {
  ParsedExcelWorkbook,
  colIndexToLabel,
  parseXlsxBlob,
} from '../../utils/xlsxParser';
import { cn } from '../../utils/cn';

interface ExcelSheetViewerProps {
  attachment: FileAttachment;
  className?: string;
  compact?: boolean;
}

export const ExcelSheetViewer: React.FC<ExcelSheetViewerProps> = ({
  attachment,
  className = '',
  compact = false,
}) => {
  const [workbook, setWorkbook] = useState<ParsedExcelWorkbook | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearch, setShowSearch] = useState(false);

  const ext = getFileExtension(attachment.name);
  const isLegacyXls = ext === 'xls';

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setWorkbook(null);
    setActiveSheetIdx(0);
    setSearchQuery('');

    if (isLegacyXls) {
      setLoading(false);
      setErrorMsg(
        'Format .xls lama (Excel 97-2003) tidak dapat diurai langsung di browser. Simpan ulang sebagai .xlsx agar lembar kerja dapat dipratinjau langsung tanpa unduh.'
      );
      return;
    }

    const loadWorkbook = async () => {
      try {
        const blob = await getUploadedFileBlob(attachment.storageKey, attachment.url);
        if (!blob) {
          if (active) {
            setErrorMsg(
              'Berkas contoh bawaan tidak memiliki isi spreadsheet fisik. Unggah file .xlsx asli untuk melihat pratinjau tabel lembar kerja.'
            );
            setLoading(false);
          }
          return;
        }

        const parsed = await parseXlsxBlob(blob);
        if (!active) return;

        if (parsed.sheets.length === 0) {
          setErrorMsg('File Excel ini tidak memiliki sheet yang dapat dibaca.');
        } else {
          setWorkbook(parsed);
        }
      } catch {
        if (active) {
          setErrorMsg(
            'Gagal membaca isi file .xlsx. Pastikan file tidak terkunci password atau rusak.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadWorkbook();
    return () => {
      active = false;
    };
  }, [attachment.storageKey, attachment.url, attachment.name, isLegacyXls]);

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

  const activeSheet = workbook?.sheets[activeSheetIdx] || null;
  const trimmedSearch = searchQuery.trim().toLowerCase();

  const matchCount = useMemo(() => {
    if (!activeSheet || !trimmedSearch) return 0;
    let count = 0;
    for (const row of activeSheet.rows) {
      for (const cell of row) {
        if (!cell.hidden && cell.value && cell.value.toLowerCase().includes(trimmedSearch)) {
          count += 1;
        }
      }
    }
    return count;
  }, [activeSheet, trimmedSearch]);

  if (loading) {
    return (
      <div className={cn('rounded-xl border border-slate-200 bg-slate-50 p-10 text-center space-y-2', className)}>
        <Loader2 className="w-6 h-6 text-[#142B50] animate-spin mx-auto" aria-hidden="true" />
        <p className="text-xs font-semibold text-slate-700">Memuat lembar kerja Excel...</p>
        <p className="text-[11px] text-slate-400">{attachment.name}</p>
      </div>
    );
  }

  if (errorMsg || !workbook || !activeSheet) {
    return (
      <div className={cn('rounded-xl border border-slate-200 bg-slate-50 p-6 sm:p-8 text-center space-y-3', className)}>
        <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 mx-auto flex items-center justify-center">
          <AlertCircle className="w-5 h-5" aria-hidden="true" />
        </div>
        <p className="text-xs sm:text-sm font-bold text-slate-900">{attachment.name}</p>
        <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
          {errorMsg || 'Lembar kerja tidak tersedia untuk pratinjau.'}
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

  const viewerContent = (
    <div
      className={cn(
        'border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col',
        isFullscreen
          ? 'fixed inset-0 z-[150] m-0 rounded-none border-none bg-white'
          : cn('rounded-xl', className)
      )}
    >
      {/* Top Toolbar */}
      <div className="px-2.5 sm:px-4 py-2 bg-[#142B50] text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold truncate">{attachment.name}</span>
          <span className="text-[11px] font-bold bg-white/15 px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
            {workbook.sheets.length} Sheet
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setShowSearch((prev) => {
                if (prev) setSearchQuery('');
                return !prev;
              });
            }}
            className={cn(
              'inline-flex items-center justify-center gap-1 min-h-[36px] min-w-[36px] px-2 sm:px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer',
              showSearch ? 'bg-white text-[#142B50]' : 'bg-white/10 text-white hover:bg-white/20'
            )}
            title="Cari sel dalam sheet"
            aria-label="Cari teks di dalam sheet Excel"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Cari</span>
          </button>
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
            aria-label="Unduh file Excel asli"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Optional Search Bar */}
      {showSearch && (
        <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-2 shrink-0">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Cari data di sheet "${activeSheet.name}"...`}
            className="flex-1 text-base sm:text-xs bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            autoFocus
          />
          {trimmedSearch && (
            <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap">
              {matchCount} cocok
            </span>
          )}
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200 cursor-pointer"
              aria-label="Bersihkan pencarian"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Truncation Info Banner */}
      {(activeSheet.truncatedRows || activeSheet.truncatedCols) && (
        <div className="px-3 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 flex items-center justify-between gap-2 shrink-0">
          <span>
            Menampilkan {activeSheet.rows.length} dari {activeSheet.totalRows} baris dan {activeSheet.colCount} dari {activeSheet.totalCols} kolom pertama. Unduh file asli untuk data lengkap.
          </span>
        </div>
      )}

      {/* Spreadsheet Grid Viewport */}
      <div
        className={cn(
          'overflow-auto overscroll-contain bg-white',
          isFullscreen
            ? 'flex-1 min-h-0'
            : compact
            ? 'h-[58vh]'
            : 'max-h-[560px] min-h-[260px]'
        )}
      >
        {activeSheet.rows.length === 0 || activeSheet.colCount === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Sheet &ldquo;{activeSheet.name}&rdquo; kosong.
          </div>
        ) : (
          <table className="border-collapse text-[11px] sm:text-xs text-slate-800 min-w-full">
            <thead className="sticky top-0 z-20">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-30 w-10 min-w-[40px] bg-slate-100 border-b border-r border-slate-300 text-[10px] font-semibold text-slate-500 text-center select-none"
                >
                  #
                </th>
                {Array.from({ length: activeSheet.colCount }).map((_, cIdx) => (
                  <th
                    key={cIdx}
                    scope="col"
                    style={{ minWidth: `${Math.min(220, activeSheet.colWidthsPx[cIdx] || 110)}px` }}
                    className="bg-slate-100 border-b border-r border-slate-300 px-2 py-1.5 text-[10px] font-bold text-slate-600 text-center select-none"
                  >
                    {colIndexToLabel(cIdx)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeSheet.rows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-blue-50/30">
                  <th
                    scope="row"
                    className="sticky left-0 z-10 w-10 min-w-[40px] bg-slate-50 border-b border-r border-slate-200 px-1.5 py-1 text-[10px] font-medium text-slate-500 text-center select-none tabular-nums"
                  >
                    {rIdx + 1}
                  </th>
                  {row.map((cell, cIdx) => {
                    if (cell.hidden) return null;
                    const isMatch =
                      !!trimmedSearch &&
                      !!cell.value &&
                      cell.value.toLowerCase().includes(trimmedSearch);

                    return (
                      <td
                        key={cIdx}
                        rowSpan={cell.rowSpan}
                        colSpan={cell.colSpan}
                        style={{
                          backgroundColor: isMatch ? '#FEF08A' : cell.bgColor || undefined,
                          color: isMatch ? '#0F172A' : cell.textColor || undefined,
                          textAlign: cell.align || 'left',
                          fontWeight: cell.bold ? 700 : 400,
                          fontStyle: cell.italic ? 'italic' : 'normal',
                        }}
                        className={cn(
                          'border-b border-r border-slate-200 px-2.5 py-1.5 align-middle whitespace-pre-wrap break-words max-w-[320px]',
                          cell.isNumeric && 'tabular-nums'
                        )}
                      >
                        {cell.value}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Bottom Sheet Tabs & Stats Bar */}
      <div
        className={cn(
          'px-2.5 sm:px-3 py-1.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0',
          isFullscreen && 'pb-[max(0.5rem,env(safe-area-inset-bottom))]'
        )}
      >
        <div className="flex items-center gap-1 overflow-x-auto py-0.5 min-w-0">
          {workbook.sheets.map((sheet, idx) => {
            const isActive = idx === activeSheetIdx;
            return (
              <button
                key={`${sheet.name}-${idx}`}
                type="button"
                onClick={() => setActiveSheetIdx(idx)}
                className={cn(
                  'px-3 py-1.5 min-h-[34px] rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0',
                  isActive
                    ? 'bg-white text-[#142B50] border border-slate-300 shadow-sm'
                    : 'text-slate-600 hover:bg-slate-200/70'
                )}
              >
                {sheet.name}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap shrink-0 hidden sm:inline">
          {activeSheet.totalRows} baris x {activeSheet.totalCols} kolom
        </span>
      </div>
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(viewerContent, document.body);
  }

  return viewerContent;
};
