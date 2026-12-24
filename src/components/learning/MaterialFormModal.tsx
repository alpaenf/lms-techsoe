import React, { useEffect, useState } from 'react';
import {
  FileText,
  Link as LinkIcon,
  AlignLeft,
  AlertCircle,
  CheckCircle2,
  X,
  Plus,
  Video,
  Globe,
  Presentation,
  FileSpreadsheet,
} from 'lucide-react';
import { FileAttachment, LearningMaterial, MaterialLinkItem, Subject } from '../../types';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { MediaEmbed } from '../common/MediaEmbed';
import { FileDropzone } from '../common/FileDropzone';
import {
  DOCUMENT_EXTENSIONS,
  MAX_UPLOAD_SIZE_MB,
  getFileCategory,
  getFileExtension,
  parseMediaUrl,
  validateFileUpload,
} from '../../utils/media';
import { saveUploadedFile } from '../../utils/fileStorage';

interface MaterialFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  subject: Subject;
  initialMaterial?: LearningMaterial | null;
  nextMeetingNumber: number;
  onSave: (data: Omit<LearningMaterial, 'id' | 'comments'>) => void;
}

function getDocBadgeInfo(att: FileAttachment): { label: string; icon: React.ReactNode } {
  const cat = getFileCategory(att.name, att.mimeType);
  const ext = getFileExtension(att.name).toUpperCase();
  if (cat === 'ppt') {
    return { label: ext || 'PPT', icon: <Presentation className="w-4 h-4 text-amber-700 shrink-0" /> };
  }
  if (cat === 'excel') {
    return { label: ext || 'XLS', icon: <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" /> };
  }
  if (cat === 'pdf') {
    return { label: 'PDF', icon: <FileText className="w-4 h-4 text-rose-700 shrink-0" /> };
  }
  return { label: ext || 'DOC', icon: <FileText className="w-4 h-4 text-[#142B50] shrink-0" /> };
}

export const MaterialFormModal: React.FC<MaterialFormModalProps> = ({
  isOpen,
  onClose,
  subject,
  initialMaterial,
  nextMeetingNumber,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [chapter, setChapter] = useState('');
  const [meetingNumber, setMeetingNumber] = useState(nextMeetingNumber);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');

  const [fileAttachments, setFileAttachments] = useState<FileAttachment[]>([]);
  const [mediaLinks, setMediaLinks] = useState<MaterialLinkItem[]>([]);
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkTitleInput, setLinkTitleInput] = useState('');

  const [uploadError, setUploadError] = useState('');
  const [urlError, setUrlError] = useState('');
  const [formError, setFormError] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (initialMaterial) {
      setTitle(initialMaterial.title);
      setChapter(initialMaterial.chapter);
      setMeetingNumber(initialMaterial.meetingNumber);
      setDurationMinutes(initialMaterial.durationMinutes);
      setSummary(initialMaterial.summary);
      setContent(initialMaterial.content);

      const existingFiles: FileAttachment[] =
        initialMaterial.fileAttachments && initialMaterial.fileAttachments.length > 0
          ? initialMaterial.fileAttachments
          : initialMaterial.fileAttachment
          ? [initialMaterial.fileAttachment]
          : [];
      setFileAttachments(existingFiles);

      const existingLinks: MaterialLinkItem[] =
        initialMaterial.mediaLinks && initialMaterial.mediaLinks.length > 0
          ? initialMaterial.mediaLinks
          : initialMaterial.externalUrl || initialMaterial.videoUrl
          ? [
              {
                id: 'link-legacy-0',
                url: initialMaterial.externalUrl || initialMaterial.videoUrl || '',
                title: initialMaterial.title,
              },
            ]
          : [];
      setMediaLinks(existingLinks);
    } else {
      setTitle('');
      setChapter('Bab 1: Pengantar Materi');
      setMeetingNumber(nextMeetingNumber);
      setDurationMinutes(45);
      setSummary('');
      setContent('');
      setFileAttachments([]);
      setMediaLinks([]);
    }
    setLinkUrlInput('');
    setLinkTitleInput('');
    setUploadError('');
    setUrlError('');
    setFormError('');
  }, [isOpen, initialMaterial, nextMeetingNumber]);

  const handleFilesSelect = async (files: File[]) => {
    setUploadError('');
    setFormError('');

    const validFiles: File[] = [];
    const errors: string[] = [];

    for (const file of files) {
      const validation = validateFileUpload(file, DOCUMENT_EXTENSIONS, MAX_UPLOAD_SIZE_MB);
      if (!validation.valid) {
        errors.push(`${file.name}: ${validation.error || 'File tidak valid.'}`);
      } else {
        validFiles.push(file);
      }
    }

    if (errors.length > 0) {
      setUploadError(errors.join(' '));
    }

    if (validFiles.length === 0) return;

    setIsUploading(true);
    try {
      const savedList: FileAttachment[] = [];
      for (const file of validFiles) {
        const saved = await saveUploadedFile(file, 'materials');
        savedList.push(saved);
      }
      setFileAttachments((prev) => [...prev, ...savedList]);
    } catch {
      setUploadError('Gagal menyimpan sebagian atau seluruh berkas. Silakan coba lagi.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveFile = (index: number) => {
    setFileAttachments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAddLink = () => {
    setUrlError('');
    setFormError('');
    const parsed = parseMediaUrl(linkUrlInput);
    if (parsed.kind === 'empty' || parsed.kind === 'invalid') {
      setUrlError('Masukkan URL YouTube, Google Drive, atau artikel yang valid (diawali https://).');
      return;
    }

    const newItem: MaterialLinkItem = {
      id: `link-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: parsed.externalUrl,
      title: linkTitleInput.trim() || undefined,
    };

    setMediaLinks((prev) => [...prev, newItem]);
    setLinkUrlInput('');
    setLinkTitleInput('');
  };

  const handleRemoveLink = (id: string) => {
    setMediaLinks((prev) => prev.filter((item) => item.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    setUrlError('');
    setFormError('');

    if (!title.trim()) return;

    // Auto-include any pending URL typed into the input field
    let finalLinks = [...mediaLinks];
    if (linkUrlInput.trim()) {
      const parsedPending = parseMediaUrl(linkUrlInput);
      if (parsedPending.kind === 'invalid') {
        setUrlError('Tautan pada kolom input belum valid. Perbaiki atau kosongkan sebelum menyimpan.');
        return;
      }
      if (parsedPending.kind !== 'empty') {
        finalLinks.push({
          id: `link-${Date.now()}`,
          url: parsedPending.externalUrl,
          title: linkTitleInput.trim() || undefined,
        });
      }
    }

    const hasFiles = fileAttachments.length > 0;
    const hasLinks = finalLinks.length > 0;
    const hasText = content.trim().length > 0;

    if (!hasFiles && !hasLinks && !hasText) {
      setFormError('Tambahkan minimal satu dokumen, tautan video/artikel, atau isi teks materi.');
      return;
    }

    // Derive legacy compatibility fields
    const firstFile = fileAttachments[0];
    const firstLink = finalLinks[0];
    const firstParsedLink = firstLink ? parseMediaUrl(firstLink.url) : null;

    let materialCategory: LearningMaterial['materialCategory'] = 'text';
    if (hasFiles && hasLinks) {
      materialCategory = 'mixed';
    } else if (hasFiles) {
      materialCategory = 'document';
    } else if (hasLinks) {
      materialCategory = 'link';
    }

    let resolvedType: LearningMaterial['type'] = 'article';
    if (firstFile) {
      const fCat = getFileCategory(firstFile.name, firstFile.mimeType);
      resolvedType = fCat === 'ppt' ? 'presentation' : 'pdf';
    } else if (firstParsedLink && (firstParsedLink.kind === 'youtube' || firstParsedLink.kind === 'gdrive')) {
      resolvedType = 'video';
    }

    const finalExternalUrl = firstLink ? firstLink.url : undefined;
    const finalVideoUrl =
      firstParsedLink && (firstParsedLink.kind === 'youtube' || firstParsedLink.kind === 'gdrive')
        ? firstParsedLink.embedUrl || firstParsedLink.externalUrl
        : undefined;

    onSave({
      subjectId: subject.id,
      subjectName: subject.name,
      classId: subject.classId,
      title: title.trim(),
      chapter: chapter.trim() || 'Materi Pembelajaran',
      meetingNumber: Number(meetingNumber) || nextMeetingNumber,
      type: resolvedType,
      materialCategory,
      summary: summary.trim() || title.trim(),
      content:
        content.trim() ||
        (hasFiles && hasLinks
          ? 'Pelajari seluruh dokumen dan media tautan pada pertemuan ini, lalu ajukan pertanyaan pada kolom diskusi.'
          : hasFiles
          ? `Silakan pelajari ${fileAttachments.length > 1 ? `${fileAttachments.length} dokumen materi` : `dokumen materi "${firstFile?.name}"`} di atas.`
          : 'Simak media pembelajaran yang ditautkan pada halaman ini dan ajukan pertanyaan di kolom diskusi.'),
      fileAttachment: firstFile,
      fileAttachments: hasFiles ? fileAttachments : undefined,
      fileUrl: firstFile?.url,
      videoUrl: finalVideoUrl,
      externalUrl: finalExternalUrl,
      mediaLinks: hasLinks ? finalLinks : undefined,
      durationMinutes: Number(durationMinutes) || 45,
      publishedAt: initialMaterial?.publishedAt || new Date().toISOString(),
      isCompletedByStudent: initialMaterial?.isCompletedByStudent || false,
    });

    onClose();
  };

  const pendingLinkPreview = linkUrlInput.trim() ? parseMediaUrl(linkUrlInput) : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialMaterial ? 'Edit Modul Bahan Ajar' : 'Tambah Modul Bahan Ajar Baru'}
      description={`Mata Pelajaran: ${subject.name} (${subject.className})`}
      maxWidth="2xl"
      footer={
        <div className="w-full flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0"
          >
            Batal
          </Button>
          <Button
            type="submit"
            form="material-form"
            variant="primary"
            size="sm"
            disabled={isUploading}
            className="w-full sm:w-auto justify-center min-h-[44px] sm:min-h-0"
          >
            {initialMaterial ? 'Simpan Perubahan' : 'Publikasikan Materi'}
          </Button>
        </div>
      }
    >
      <form id="material-form" onSubmit={handleSubmit} className="space-y-5">
        {/* Basic Metadata */}
        <div className="space-y-3">
          <div>
            <label htmlFor="mat-title" className="block text-xs font-semibold text-slate-700 mb-1">
              Judul Materi
            </label>
            <input
              id="mat-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Pertemuan 3: Struktur Data Stack & Queue"
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs min-h-[44px] sm:min-h-0 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2">
              <label htmlFor="mat-chapter" className="block text-xs font-semibold text-slate-700 mb-1">
                Bab / Topik Kurikulum
              </label>
              <input
                id="mat-chapter"
                type="text"
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                placeholder="Bab 2: Algoritma & Pemrograman"
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs min-h-[44px] sm:min-h-0 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
            <div>
              <label htmlFor="mat-meeting" className="block text-xs font-semibold text-slate-700 mb-1">
                Pertemuan Ke-
              </label>
              <input
                id="mat-meeting"
                type="number"
                min={1}
                value={meetingNumber}
                onChange={(e) => setMeetingNumber(Number(e.target.value))}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs min-h-[44px] sm:min-h-0 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
            <div>
              <label htmlFor="mat-duration" className="block text-xs font-semibold text-slate-700 mb-1">
                Estimasi (Menit)
              </label>
              <input
                id="mat-duration"
                type="number"
                min={5}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs min-h-[44px] sm:min-h-0 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
          </div>
        </div>

        {/* Tip Banner: Multi-format support */}
        <div className="px-3.5 py-2.5 rounded-xl bg-[#EAF0F8] border border-[#142B50]/15 text-[11px] text-[#142B50] leading-relaxed">
          Anda dapat menggabungkan <strong>beberapa dokumen berbeda</strong> (PDF, Word, PPT, Excel), <strong>tautan video/artikel</strong>, dan <strong>materi teks</strong> sekaligus dalam satu pertemuan.
        </div>

        {/* Section 1: Multi-Document Upload */}
        <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="mat-file-input" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#142B50]" aria-hidden="true" />
              <span>Lampiran Dokumen / File</span>
            </label>
            <span className="text-[11px] font-semibold text-slate-500">
              {fileAttachments.length} berkas
            </span>
          </div>

          <FileDropzone
            id="mat-file-input"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
            multiple
            onFilesSelect={handleFilesSelect}
            isUploading={isUploading}
            actionLabel="Pilih satu atau beberapa file"
            hint={`Bisa gabung PDF, Word, PPT, Excel sekaligus (maks. ${MAX_UPLOAD_SIZE_MB}MB per file)`}
            compact
          />

          {fileAttachments.length > 0 && (
            <div className="space-y-2">
              {fileAttachments.map((att, idx) => {
                const badge = getDocBadgeInfo(att);
                return (
                  <div
                    key={`${att.storageKey || att.name}-${idx}`}
                    className="p-2.5 rounded-lg bg-white border border-emerald-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      {badge.icon}
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                        {badge.label}
                      </span>
                      <span className="font-semibold text-slate-900 truncate">{att.name}</span>
                      <span className="text-slate-500 shrink-0 text-[11px]">({att.size})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(idx)}
                      className="w-8 h-8 flex items-center justify-center text-slate-500 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer shrink-0"
                      aria-label={`Hapus berkas ${att.name}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {uploadError && (
            <p className="text-xs text-red-600 font-medium flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </p>
          )}
        </div>

        {/* Section 2: Multi-Link Video / Article */}
        <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="mat-media-url" className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <LinkIcon className="w-4 h-4 text-[#142B50]" aria-hidden="true" />
              <span>Tautan Video (YouTube / Google Drive) & Artikel</span>
            </label>
            <span className="text-[11px] font-semibold text-slate-500">
              {mediaLinks.length} tautan
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-7">
              <input
                id="mat-media-url"
                type="url"
                value={linkUrlInput}
                onChange={(e) => {
                  setLinkUrlInput(e.target.value);
                  setUrlError('');
                  setFormError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLink();
                  }
                }}
                placeholder="https://www.youtube.com/watch?v=... atau link GDrive"
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs min-h-[44px] sm:min-h-0 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
            <div className="sm:col-span-3">
              <input
                type="text"
                value={linkTitleInput}
                onChange={(e) => setLinkTitleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddLink();
                  }
                }}
                placeholder="Label (opsional)"
                aria-label="Label tautan opsional"
                className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs min-h-[44px] sm:min-h-0 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={handleAddLink}
                className="w-full min-h-[44px] sm:min-h-[34px] px-3 py-2 rounded-lg bg-[#142B50] text-white text-xs font-semibold hover:bg-[#1e3d70] transition-colors inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tambah</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Link YouTube biasa dan link Google Drive (/view) otomatis dikonversi menjadi pemutar video embed.
          </p>

          {urlError && (
            <p className="text-xs text-red-600 font-medium flex items-start gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{urlError}</span>
            </p>
          )}

          {pendingLinkPreview && pendingLinkPreview.kind !== 'empty' && pendingLinkPreview.kind !== 'invalid' && (
            <MediaEmbed url={linkUrlInput} title={linkTitleInput || 'Pratinjau Tautan'} compact />
          )}

          {mediaLinks.length > 0 && (
            <div className="space-y-2">
              {mediaLinks.map((item) => {
                const parsed = parseMediaUrl(item.url);
                const isVideo = parsed.kind === 'youtube' || parsed.kind === 'gdrive';
                return (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {isVideo ? (
                        <Video className="w-4 h-4 text-[#142B50] shrink-0" aria-hidden="true" />
                      ) : (
                        <Globe className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
                      )}
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#EAF0F8] text-[#142B50] shrink-0">
                        {parsed.kind === 'youtube'
                          ? 'YouTube'
                          : parsed.kind === 'gdrive'
                          ? 'GDrive'
                          : 'Artikel'}
                      </span>
                      <div className="min-w-0 flex-1">
                        {item.title && (
                          <p className="font-semibold text-slate-900 truncate">{item.title}</p>
                        )}
                        <p className="text-[11px] text-slate-500 truncate">{item.url}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveLink(item.id)}
                      className="w-8 h-8 flex items-center justify-center text-slate-500 hover:text-red-600 rounded-lg hover:bg-red-50 cursor-pointer shrink-0"
                      aria-label={`Hapus tautan ${item.title || item.url}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Section 3: Summary & Text Content */}
        <div className="space-y-3">
          <div>
            <label htmlFor="mat-summary" className="block text-xs font-semibold text-slate-700 mb-1">
              Ringkasan Singkat
            </label>
            <input
              id="mat-summary"
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Tujuan pembelajaran atau poin utama materi ini..."
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs min-h-[44px] sm:min-h-0 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
          </div>

          <div>
            <label htmlFor="mat-content" className="text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
              <AlignLeft className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Isi Materi Teks / Catatan untuk Siswa (Opsional jika ada file/tautan)</span>
            </label>
            <textarea
              id="mat-content"
              rows={4}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
                setFormError('');
              }}
              placeholder="Tuliskan penjelasan materi, rangkuman, atau panduan belajar bagi siswa..."
              className="w-full px-3 py-2.5 sm:py-2 text-base sm:text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
          </div>
        </div>

        {formError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}
      </form>
    </Modal>
  );
};
