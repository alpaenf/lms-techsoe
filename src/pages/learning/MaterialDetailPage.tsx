import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  MessageSquare,
  Sparkles,
  Send,
  FileText,
  Download,
  Eye,
  Pencil,
  ShieldCheck,
  ExternalLink,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { LearningMaterial } from '../../types';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { MediaEmbed } from '../../components/common/MediaEmbed';
import { FilePreviewModal } from '../../components/common/FilePreviewModal';
import { PptSlideViewer } from '../../components/common/PptSlideViewer';
import { DocxDocumentViewer } from '../../components/common/DocxDocumentViewer';
import { ExcelSheetViewer } from '../../components/common/ExcelSheetViewer';
import { MaterialFormModal } from '../../components/learning/MaterialFormModal';
import { getFileCategory, isSafeExternalUrl } from '../../utils/media';
import { getUploadedFileUrl, triggerAttachmentDownload } from '../../utils/fileStorage';

export const MaterialDetailPage: React.FC = () => {
  const { materialId } = useParams<{ materialId: string }>();
  const navigate = useNavigate();
  const {
    materials,
    subjects,
    toggleMaterialCompleted,
    addMaterialComment,
    updateMaterial,
    currentUser,
  } = useStore();

  const material = materials.find((m) => m.id === materialId) || materials[0];
  const subject = subjects.find((s) => s.id === material.subjectId) || subjects[0];

  const [commentText, setCommentText] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [inlineFileUrl, setInlineFileUrl] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isTeacher = currentUser.role === 'guru';
  const isStudent = currentUser.role === 'siswa';
  const isSupervisor = currentUser.role === 'admin' || currentUser.role === 'kepala';

  const fileCategory = material.fileAttachment
    ? getFileCategory(material.fileAttachment.name, material.fileAttachment.mimeType)
    : null;
  const mediaLink = material.externalUrl || material.videoUrl;

  useEffect(() => {
    let active = true;
    if (!material.fileAttachment) {
      setInlineFileUrl('');
      return;
    }
    getUploadedFileUrl(material.fileAttachment.storageKey, material.fileAttachment.url).then((url) => {
      if (active) setInlineFileUrl(url);
    });
    return () => {
      active = false;
    };
  }, [material.fileAttachment]);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleToggleComplete = () => {
    toggleMaterialCompleted(material.id);
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    addMaterialComment(material.id, {
      authorId: currentUser.id,
      authorName: currentUser.name,
      authorRole: currentUser.role,
      content: commentText,
    });
    setCommentText('');
  };

  const handleDownload = async () => {
    const ok = await triggerAttachmentDownload(material.fileAttachment);
    if (!ok) {
      triggerToast('Ini adalah data contoh. Unggah file asli agar bisa diunduh.');
    }
  };

  const handleSaveEdit = (data: Omit<LearningMaterial, 'id' | 'comments'>) => {
    updateMaterial(material.id, data);
    triggerToast('Perubahan materi berhasil disimpan.');
  };

  const canInlinePdfPreview =
    fileCategory === 'pdf' &&
    !!inlineFileUrl &&
    inlineFileUrl !== '#demo-download' &&
    isSafeExternalUrl(inlineFileUrl);

  return (
    <div className="space-y-6">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#142B50] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <Breadcrumb
        items={[
          { label: 'Kelas Virtual', href: '/virtual-classes' },
          { label: material.subjectName, href: `/subjects/${material.subjectId}` },
          { label: material.title },
        ]}
      />

      {/* Main Material Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-8 border-b border-slate-200 bg-[#F5F7FB]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">Pertemuan {material.meetingNumber}</Badge>
              <span className="text-xs text-slate-500 font-medium">
                {material.subjectName}
              </span>
              {isSupervisor && (
                <Badge variant="default" size="sm">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Supervisi Read-Only
                  </span>
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {material.durationMinutes} Menit
              </span>
            </div>
          </div>

          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            {material.title}
          </h1>
          <p className="text-xs text-slate-600 mt-1 font-medium">{material.chapter}</p>

          {/* Action Toolbar */}
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            {isStudent && (
              <>
                <Button
                  variant={material.isCompletedByStudent ? 'outline' : 'primary'}
                  size="sm"
                  onClick={handleToggleComplete}
                  leftIcon={
                    <CheckCircle2
                      className={`w-4 h-4 ${material.isCompletedByStudent ? 'text-emerald-600' : ''}`}
                    />
                  }
                >
                  {material.isCompletedByStudent
                    ? 'Selesai Dipelajari (Klik untuk Batal)'
                    : 'Tandai Selesai Membaca'}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/ai/assistant')}
                  leftIcon={<Sparkles className="w-4 h-4 text-[#142B50]" />}
                >
                  Tanya AI Tutor tentang Topik Ini
                </Button>
              </>
            )}

            {isTeacher && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsEditOpen(true)}
                leftIcon={<Pencil className="w-4 h-4" />}
              >
                Edit Materi
              </Button>
            )}
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-10 max-w-4xl mx-auto space-y-6 text-xs sm:text-sm leading-relaxed">
          <div className="bg-blue-50/70 border border-blue-200/80 p-4 rounded-xl text-xs text-blue-900 font-medium">
            <strong>Ringkasan Pertemuan:</strong> {material.summary}
          </div>

          {/* Document Attachment Block (PPTX Slide Viewer / DOCX Page Viewer / PDF / Excel) */}
          {material.fileAttachment && (
            fileCategory === 'ppt' ? (
              <div className="space-y-2.5">
                <PptSlideViewer attachment={material.fileAttachment} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
                  <span>
                    Gunakan tombol <strong>Sebelumnya / Berikutnya</strong> atau panah keyboard (← / →) untuk berpindah slide.
                  </span>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-[#142B50] hover:underline font-medium cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Unduh file asli ({material.fileAttachment.size})</span>
                  </button>
                </div>
              </div>
            ) : fileCategory === 'doc' ? (
              <div className="space-y-2.5">
                <DocxDocumentViewer attachment={material.fileAttachment} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
                  <span>
                    Gulir untuk membaca halaman dokumen, gunakan kontrol zoom, atau klik layar penuh.
                  </span>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-[#142B50] hover:underline font-medium cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Unduh file asli ({material.fileAttachment.size})</span>
                  </button>
                </div>
              </div>
            ) : fileCategory === 'excel' ? (
              <div className="space-y-2.5">
                <ExcelSheetViewer attachment={material.fileAttachment} />
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
                  <span>
                    Pilih tab sheet di bawah, gunakan tombol <strong>Cari</strong> untuk menyorot sel, atau buka layar penuh.
                  </span>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-[#142B50] hover:underline font-medium cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Unduh file asli ({material.fileAttachment.size})</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#EAF0F8] text-[#142B50] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {material.fileAttachment.name}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 uppercase">
                        {fileCategory || 'Dokumen'} • {material.fileAttachment.size}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {fileCategory === 'pdf' && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setIsPreviewOpen(true)}
                        leftIcon={<Eye className="w-3.5 h-3.5" />}
                      >
                        Pratinjau PDF
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={handleDownload}
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                    >
                      Unduh
                    </Button>
                  </div>
                </div>

                {/* Inline PDF Preview */}
                {canInlinePdfPreview && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <div className="px-4 py-2 bg-slate-200/70 border-b border-slate-200 flex items-center justify-between text-[11px] text-slate-700 font-semibold">
                      <span>Pratinjau Langsung Dokumen PDF</span>
                      <a
                        href={inlineFileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[#142B50] hover:underline"
                      >
                        <span>Buka Layar Penuh</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <iframe
                      src={inlineFileUrl}
                      title={material.fileAttachment.name}
                      className="w-full h-[520px] bg-white"
                    />
                  </div>
                )}
              </div>
            )
          )}

          {/* Embedded Video (YouTube / Google Drive) or External Article */}
          {mediaLink && (
            <MediaEmbed url={mediaLink} title={material.title} />
          )}

          {/* Text Content */}
          {material.content && (
            <div className="whitespace-pre-line text-slate-700 leading-relaxed font-sans space-y-4">
              {material.content}
            </div>
          )}
        </div>
      </div>

      {/* Discussion & Question Forum */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-1">
          <MessageSquare className="w-4 h-4 text-[#142B50]" />
          <span>Tanya Jawab & Diskusi Materi ({material.comments?.length || 0})</span>
        </h2>
        <p className="text-xs text-slate-500 mb-5">
          {isSupervisor
            ? 'Tampilan diskusi kelas dalam mode pemantauan read-only.'
            : 'Ajukan pertanyaan kepada guru pengampu atau diskusikan konsep bersama teman sekelas.'}
        </p>

        {/* Post Comment Input (hidden for read-only supervisors) */}
        {!isSupervisor && (
          <form onSubmit={handleAddComment} className="flex gap-2 mb-6">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Ketik pertanyaan atau tanggapan Anda..."
              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
            <Button type="submit" variant="primary" size="sm" rightIcon={<Send className="w-3.5 h-3.5" />}>
              Kirim
            </Button>
          </form>
        )}

        {/* Comments List */}
        <div className="space-y-3">
          {!material.comments || material.comments.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 text-center">
              Belum ada pertanyaan pada pertemuan ini.
            </p>
          ) : (
            material.comments.map((comm) => (
              <div key={comm.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60">
                <div className="flex items-center justify-between text-xs mb-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{comm.authorName}</span>
                    <Badge variant={comm.authorRole === 'guru' ? 'primary' : 'default'} size="sm">
                      {comm.authorRole === 'guru' ? 'Guru' : 'Siswa'}
                    </Badge>
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {new Date(comm.createdAt).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    WIB
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed mt-2">{comm.content}</p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* PDF Preview Modal */}
      <FilePreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        attachment={material.fileAttachment || null}
        title={`Pratinjau Dokumen: ${material.fileAttachment?.name || ''}`}
      />

      {/* Teacher Edit Material Modal */}
      <MaterialFormModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        subject={subject}
        initialMaterial={material}
        nextMeetingNumber={material.meetingNumber}
        onSave={handleSaveEdit}
      />
    </div>
  );
};
