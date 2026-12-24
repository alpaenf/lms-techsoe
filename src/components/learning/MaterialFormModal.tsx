import React, { useEffect, useState } from 'react';
import {
  FileText,
  Link as LinkIcon,
  AlignLeft,
  Upload,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';
import { FileAttachment, LearningMaterial, Subject } from '../../types';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { MediaEmbed } from '../common/MediaEmbed';
import {
  DOCUMENT_EXTENSIONS,
  MAX_UPLOAD_SIZE_MB,
  getFileCategory,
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

type CategoryType = 'document' | 'link' | 'text';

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
  const [category, setCategory] = useState<CategoryType>('text');
  const [content, setContent] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [fileAttachment, setFileAttachment] = useState<FileAttachment | undefined>(undefined);
  const [uploadError, setUploadError] = useState('');
  const [urlError, setUrlError] = useState('');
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

      const inferredCategory: CategoryType =
        initialMaterial.materialCategory ||
        (initialMaterial.fileAttachment || initialMaterial.type === 'pdf' || initialMaterial.type === 'presentation'
          ? 'document'
          : initialMaterial.externalUrl || initialMaterial.videoUrl || initialMaterial.type === 'video'
          ? 'link'
          : 'text');

      setCategory(inferredCategory);
      setMediaUrl(initialMaterial.externalUrl || initialMaterial.videoUrl || '');
      setFileAttachment(initialMaterial.fileAttachment);
    } else {
      setTitle('');
      setChapter('Bab 1: Pengantar Materi');
      setMeetingNumber(nextMeetingNumber);
      setDurationMinutes(45);
      setSummary('');
      setCategory('document');
      setContent('');
      setMediaUrl('');
      setFileAttachment(undefined);
    }
    setUploadError('');
    setUrlError('');
  }, [isOpen, initialMaterial, nextMeetingNumber]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError('');
    const validation = validateFileUpload(file, DOCUMENT_EXTENSIONS, MAX_UPLOAD_SIZE_MB);
    if (!validation.valid) {
      setUploadError(validation.error || 'File tidak valid.');
      e.target.value = '';
      return;
    }

    setIsUploading(true);
    try {
      const saved = await saveUploadedFile(file, 'materials');
      setFileAttachment(saved);
    } catch {
      setUploadError('Gagal menyimpan berkas. Silakan coba lagi.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    setUrlError('');

    if (!title.trim()) return;

    if (category === 'document' && !fileAttachment) {
      setUploadError('Silakan unggah berkas dokumen (.pdf, .doc, .docx, .ppt, .pptx, .xls, .xlsx) maksimal 10MB.');
      return;
    }

    let resolvedType: LearningMaterial['type'] = 'article';
    let finalVideoUrl: string | undefined = undefined;
    let finalExternalUrl: string | undefined = undefined;

    if (category === 'document' && fileAttachment) {
      const fCat = getFileCategory(fileAttachment.name, fileAttachment.mimeType);
      resolvedType = fCat === 'ppt' ? 'presentation' : 'pdf';
    } else if (category === 'link') {
      const parsed = parseMediaUrl(mediaUrl);
      if (parsed.kind === 'empty' || parsed.kind === 'invalid') {
        setUrlError('Masukkan URL YouTube, Google Drive, atau artikel yang valid (diawali https://).');
        return;
      }
      finalExternalUrl = parsed.externalUrl;
      if (parsed.kind === 'youtube' || parsed.kind === 'gdrive') {
        resolvedType = 'video';
        finalVideoUrl = parsed.embedUrl || parsed.externalUrl;
      } else {
        resolvedType = 'article';
      }
    }

    onSave({
      subjectId: subject.id,
      subjectName: subject.name,
      classId: subject.classId,
      title: title.trim(),
      chapter: chapter.trim() || 'Materi Pembelajaran',
      meetingNumber: Number(meetingNumber) || nextMeetingNumber,
      type: resolvedType,
      materialCategory: category,
      summary: summary.trim() || title.trim(),
      content:
        content.trim() ||
        (category === 'document'
          ? `Silakan pelajari dan unduh dokumen materi "${fileAttachment?.name}" di atas.`
          : category === 'link'
          ? 'Simak media pembelajaran yang ditautkan pada halaman ini dan ajukan pertanyaan di kolom diskusi.'
          : ''),
      fileAttachment: category === 'document' ? fileAttachment : undefined,
      fileUrl: category === 'document' ? fileAttachment?.url : undefined,
      videoUrl: category === 'link' ? finalVideoUrl : undefined,
      externalUrl: category === 'link' ? finalExternalUrl : undefined,
      durationMinutes: Number(durationMinutes) || 45,
      publishedAt: initialMaterial?.publishedAt || new Date().toISOString(),
      isCompletedByStudent: initialMaterial?.isCompletedByStudent || false,
    });

    onClose();
  };

  const parsedPreview = category === 'link' ? parseMediaUrl(mediaUrl) : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialMaterial ? 'Edit Modul Bahan Ajar' : 'Tambah Modul Bahan Ajar Baru'}
      description={`Mata Pelajaran: ${subject.name} (${subject.className})`}
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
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
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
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
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="mat-chapter" className="block text-xs font-semibold text-slate-700 mb-1">
              Bab / Topik Kurikulum
            </label>
            <input
              id="mat-chapter"
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="Bab 2: Algoritma & Pemrograman"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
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
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
          </div>
        </div>

        {/* Material Type Picker */}
        <div>
          <span className="block text-xs font-semibold text-slate-700 mb-1.5">
            Tipe Materi
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              { id: 'document' as const, label: 'Dokumen/File', sub: 'PDF, Word, PPT, Excel', icon: <FileText className="w-4 h-4" /> },
              { id: 'link' as const, label: 'Tautan Video/Artikel', sub: 'YouTube, GDrive, Artikel', icon: <LinkIcon className="w-4 h-4" /> },
              { id: 'text' as const, label: 'Teks', sub: 'Penjelasan langsung', icon: <AlignLeft className="w-4 h-4" /> },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCategory(opt.id);
                  setUploadError('');
                  setUrlError('');
                }}
                className={`p-3 rounded-xl border text-left transition-colors cursor-pointer flex items-start gap-2.5 min-h-[44px] ${
                  category === opt.id
                    ? 'border-[#142B50] bg-[#EAF0F8] text-[#142B50]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="mt-0.5 shrink-0">{opt.icon}</span>
                <div className="min-w-0">
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">{opt.sub}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Conditional: Dokumen/File */}
        {category === 'document' && (
          <div className="space-y-2">
            <label htmlFor="mat-file-input" className="block text-xs font-semibold text-slate-700">
              Unggah Berkas Materi (.pdf, .doc, .docx, .ppt, .pptx, .xls, .xlsx, maksimal {MAX_UPLOAD_SIZE_MB}MB)
            </label>
            <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 text-center space-y-2">
              <Upload className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
              <div className="text-xs text-slate-600">
                <label
                  htmlFor="mat-file-input"
                  className="font-bold text-[#142B50] hover:underline cursor-pointer"
                >
                  Pilih file dari perangkat
                </label>
                <span className="text-slate-500"> (.pdf, .doc, .docx, .ppt, .pptx, .xls, .xlsx maks. 10MB)</span>
              </div>
              <input
                id="mat-file-input"
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                onChange={handleFileChange}
                className="sr-only"
              />
              {isUploading && (
                <p className="text-xs text-slate-500">Menyimpan berkas...</p>
              )}
            </div>

            {fileAttachment && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-semibold text-emerald-900 truncate">{fileAttachment.name}</span>
                  <span className="text-emerald-700 shrink-0">({fileAttachment.size})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFileAttachment(undefined)}
                  className="text-emerald-700 hover:text-red-600 p-1 rounded cursor-pointer"
                  aria-label="Hapus berkas"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {uploadError && (
              <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{uploadError}</span>
              </p>
            )}
          </div>
        )}

        {/* Conditional: Tautan Video/Artikel */}
        {category === 'link' && (
          <div className="space-y-2.5">
            <label htmlFor="mat-media-url" className="block text-xs font-semibold text-slate-700">
              URL YouTube, Google Drive, atau Artikel Eksternal
            </label>
            <input
              id="mat-media-url"
              type="url"
              value={mediaUrl}
              onChange={(e) => {
                setMediaUrl(e.target.value);
                setUrlError('');
              }}
              placeholder="https://www.youtube.com/watch?v=... atau https://drive.google.com/file/d/.../view"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
            <p className="text-[11px] text-slate-500">
              Tautan YouTube biasa dan tautan Google Drive (/view) otomatis dikonversi menjadi pemutar embed.
            </p>
            {urlError && (
              <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{urlError}</span>
              </p>
            )}
            {parsedPreview && parsedPreview.kind !== 'empty' && (
              <MediaEmbed url={mediaUrl} title={title || 'Pratinjau Media'} compact />
            )}
          </div>
        )}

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
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
          />
        </div>

        <div>
          <label htmlFor="mat-content" className="block text-xs font-semibold text-slate-700 mb-1">
            {category === 'text' ? 'Isi Materi Lengkap' : 'Catatan Tambahan untuk Siswa (Opsional)'}
          </label>
          <textarea
            id="mat-content"
            rows={category === 'text' ? 6 : 3}
            required={category === 'text'}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Tuliskan materi pembelajaran atau panduan belajar bagi siswa..."
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
          />
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isUploading}>
            {initialMaterial ? 'Simpan Perubahan' : 'Publikasikan Materi'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
