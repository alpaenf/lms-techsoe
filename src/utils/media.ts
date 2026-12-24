export type ParsedMediaKind = 'youtube' | 'gdrive' | 'article' | 'invalid' | 'empty';

export interface ParsedMediaUrl {
  kind: ParsedMediaKind;
  embedUrl: string | null;
  externalUrl: string;
  label: string;
}

export const DOCUMENT_EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'];
export const SUBMISSION_FILE_EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png'];
export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
export const LEAVE_LETTER_EXTENSIONS = ['jpg', 'jpeg', 'png', 'pdf'];
export const MAX_UPLOAD_SIZE_MB = 10;

export function isSafeExternalUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return true;
  if (trimmed.startsWith('blob:')) return true;
  if (trimmed.startsWith('data:image/') || trimmed.startsWith('data:application/pdf')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function extractYouTubeId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      if (parsed.pathname === '/watch') {
        const v = parsed.searchParams.get('v');
        return v && /^[a-zA-Z0-9_-]{6,20}$/.test(v) ? v : null;
      }
      const embedMatch = parsed.pathname.match(/^\/embed\/([a-zA-Z0-9_-]{6,20})/);
      if (embedMatch) return embedMatch[1];

      const shortsMatch = parsed.pathname.match(/^\/shorts\/([a-zA-Z0-9_-]{6,20})/);
      if (shortsMatch) return shortsMatch[1];

      const liveMatch = parsed.pathname.match(/^\/live\/([a-zA-Z0-9_-]{6,20})/);
      if (liveMatch) return liveMatch[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function extractGoogleDriveFileId(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('drive.google.com') && !host.includes('docs.google.com')) {
      return null;
    }

    // /file/d/<ID>/view or /preview
    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) return fileMatch[1];

    // /document/d/<ID>/, /presentation/d/<ID>/
    const dMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (dMatch) return dMatch[1];

    // ?id=<ID>
    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) return idParam;
  } catch {
    return null;
  }
  return null;
}

/**
 * Mengonversi URL YouTube (watch/youtu.be/shorts) ke format embed
 * dan URL Google Drive (/view atau ?id=) ke format /preview agar bisa diputar di iframe.
 */
export function parseMediaUrl(rawUrl?: string): ParsedMediaUrl {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { kind: 'empty', embedUrl: null, externalUrl: '', label: '' };
  }

  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized) && /^(www\.)?(youtube\.com|youtu\.be|drive\.google\.com)/i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  if (!isSafeExternalUrl(normalized)) {
    return { kind: 'invalid', embedUrl: null, externalUrl: '', label: 'Tautan tidak valid' };
  }

  const ytId = extractYouTubeId(normalized);
  if (ytId) {
    return {
      kind: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${ytId}`,
      externalUrl: normalized,
      label: 'Video YouTube',
    };
  }

  const gdriveId = extractGoogleDriveFileId(normalized);
  if (gdriveId) {
    return {
      kind: 'gdrive',
      embedUrl: `https://drive.google.com/file/d/${gdriveId}/preview`,
      externalUrl: normalized,
      label: 'Video / Berkas Google Drive',
    };
  }

  return {
    kind: 'article',
    embedUrl: null,
    externalUrl: normalized,
    label: 'Tautan Artikel Eksternal',
  };
}

export function getFileExtension(fileName?: string): string {
  if (!fileName) return '';
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function getFileCategory(fileName?: string, mimeType?: string): 'pdf' | 'image' | 'doc' | 'ppt' | 'excel' | 'other' {
  const ext = getFileExtension(fileName);
  const mime = (mimeType || '').toLowerCase();

  if (ext === 'pdf' || mime === 'application/pdf') return 'pdf';
  if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) || mime.startsWith('image/')) return 'image';
  if (['doc', 'docx'].includes(ext) || mime.includes('word')) return 'doc';
  if (['ppt', 'pptx'].includes(ext) || mime.includes('presentation') || mime.includes('powerpoint')) return 'ppt';
  if (['xls', 'xlsx'].includes(ext) || mime.includes('excel') || mime.includes('spreadsheet')) return 'excel';
  return 'other';
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateFileUpload(
  file: File,
  allowedExtensions: string[],
  maxSizeMB: number = MAX_UPLOAD_SIZE_MB
): { valid: boolean; error?: string } {
  const ext = getFileExtension(file.name);
  const normalizedAllowed = allowedExtensions.map((e) => e.toLowerCase().replace(/^\./, ''));

  if (!ext || !normalizedAllowed.includes(ext)) {
    return {
      valid: false,
      error: `Format file ".${ext || 'tidak diketahui'}" tidak didukung. Gunakan format: ${normalizedAllowed
        .map((e) => `.${e}`)
        .join(', ')}.`,
    };
  }

  const maxBytes = maxSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      valid: false,
      error: `Ukuran file (${formatFileSize(file.size)}) melebihi batas maksimal ${maxSizeMB} MB.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: 'File kosong dan tidak dapat diunggah.',
    };
  }

  return { valid: true };
}
