import React from 'react';
import { ExternalLink, AlertCircle, Globe, PlayCircle } from 'lucide-react';
import { parseMediaUrl } from '../../utils/media';

interface MediaEmbedProps {
  url?: string;
  title?: string;
  className?: string;
  compact?: boolean;
}

export const MediaEmbed: React.FC<MediaEmbedProps> = ({
  url,
  title = 'Pemutar Media Pembelajaran',
  className = '',
  compact = false,
}) => {
  const parsed = parseMediaUrl(url);

  if (parsed.kind === 'empty') return null;

  if (parsed.kind === 'invalid') {
    return (
      <div className={`p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2 ${className}`}>
        <AlertCircle className="w-4 h-4 shrink-0" />
        <span>URL media tidak valid. Pastikan diawali https:// atau tempel tautan YouTube / Google Drive yang benar.</span>
      </div>
    );
  }

  if (parsed.kind === 'youtube' || parsed.kind === 'gdrive') {
    return (
      <div className={`space-y-2.5 ${className}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#142B50]">
            <PlayCircle className="w-4 h-4 text-[#142B50]" aria-hidden="true" />
            <span>{parsed.label}</span>
          </span>
          <a
            href={parsed.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#142B50] hover:underline px-2.5 py-1 rounded-lg bg-[#EAF0F8] border border-slate-200"
          >
            <span>Buka di Tab Baru</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>

        <div
          className={`relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-900 ${
            compact ? 'aspect-video max-h-64' : 'aspect-video'
          }`}
        >
          <iframe
            src={parsed.embedUrl || undefined}
            title={title}
            className="absolute inset-0 w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>
    );
  }

  // External Article Link
  return (
    <div className={`p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}>
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-lg bg-[#EAF0F8] text-[#142B50] flex items-center justify-center shrink-0">
          <Globe className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900">Tautan Artikel / Sumber Eksternal</p>
          <p className="text-[11px] text-slate-500 truncate mt-0.5">{parsed.externalUrl}</p>
        </div>
      </div>
      <a
        href={parsed.externalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#142B50] text-white text-xs font-semibold hover:bg-[#1e3d70] transition-colors shrink-0 min-h-[40px]"
      >
        <span>Buka di Tab Baru</span>
        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
      </a>
    </div>
  );
};
