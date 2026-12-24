import React, { useEffect, useState, useMemo } from 'react';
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
  Presentation,
  FileSpreadsheet,
  Video,
  Globe,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { FileAttachment, LearningMaterial, MaterialLinkItem } from '../../types';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { MediaEmbed } from '../../components/common/MediaEmbed';
import { FilePreviewModal } from '../../components/common/FilePreviewModal';
import { PptSlideViewer } from '../../components/common/PptSlideViewer';
import { DocxDocumentViewer } from '../../components/common/DocxDocumentViewer';
import { ExcelSheetViewer } from '../../components/common/ExcelSheetViewer';
import { MaterialFormModal } from '../../components/learning/MaterialFormModal';
import { getFileCategory, getFileExtension, isSafeExternalUrl, parseMediaUrl } from '../../utils/media';
import { getUploadedFileUrl, triggerAttachmentDownload } from '../../utils/fileStorage';
import { cn } from '../../utils/cn';

function getAttachmentIcon(att: FileAttachment) {
  const cat = getFileCategory(att.name, att.mimeType);
  if (cat === 'ppt') return <Presentation className="w-4 h-4 shrink-0" aria-hidden="true" />;
  if (cat === 'excel') return <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />;
  return <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />;
}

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
  const [previewAttachment, setPreviewAttachment] = useState<FileAttachment | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [activeFileIdx, setActiveFileIdx] = useState(0);
  const [inlineFileUrl, setInlineFileUrl] = useState('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isTeacher = currentUser.role === 'guru';
  const isStudent = currentUser.role === 'siswa';
  const isSupervisor = currentUser.role === 'admin' || currentUser.role === 'kepala';

  const allAttachments: FileAttachment[] = useMemo(() => {
    if (material.fileAttachments && material.fileAttachments.length > 0) {
      return material.fileAttachments;
    }
    return material.fileAttachment ? [material.fileAttachment] : [];
  }, [material.fileAttachments, material.fileAttachment]);

  const allLinks: MaterialLinkItem[] = useMemo(() => {
    if (material.mediaLinks && material.mediaLinks.length > 0) {
      return material.mediaLinks;
    }
    const legacyLink = material.externalUrl || material.videoUrl;
    return legacyLink ? [{ id: 'legacy-link', url: legacyLink, title: material.title }] : [];
  }, [material.mediaLinks, material.externalUrl, material.videoUrl, material.title]);

  useEffect(() => {
    setActiveFileIdx(0);
  }, [material.id, allAttachments.length]);

  const activeFile = allAttachments[activeFileIdx] || allAttachments[0] || null;
  const activeFileCategory = activeFile
    ? getFileCategory(activeFile.name, activeFile.mimeType)
    : null;

  useEffect(() => {
    let active = true;
    if (!activeFile) {
      setInlineFileUrl('');
      return;
    }
    getUploadedFileUrl(activeFile.storageKey, activeFile.url).then((url) => {
      if (active) setInlineFileUrl(url);
    });
    return () => {
      active = false;
    };
  }, [activeFile]);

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

  const handleDownload = async (att: FileAttachment | null) => {
    if (!att) return;
    const ok = await triggerAttachmentDownload(att);
    if (!ok) {
      triggerToast('Ini adalah data contoh. Unggah file asli agar bisa diunduh.');
    }
  };

  const handleSaveEdit = (data: Omit<LearningMaterial, 'id' | 'comments'>) => {
    updateMaterial(material.id, data);
    triggerToast('Perubahan materi berhasil disimpan.');
  };

  const canInlinePdfPreview =
    activeFileCategory === 'pdf' &&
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
              {allAttachments.length > 0 && (
                <Badge variant="default" size="sm">
                  {allAttachments.length} Dokumen
                </Badge>
              )}
              {allLinks.length > 0 && (
                <Badge variant="default" size="sm">
                  {allLinks.length} Tautan Media
                </Badge>
              )}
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

          {/* Multi-Document Section */}
          {allAttachments.length > 0 && activeFile && (
            <div className="space-y-3">
              {/* Switcher Bar when there are 2+ documents */}
              {allAttachments.length > 1 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      Dokumen Lampiran ({allAttachments.length} berkas)
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Pilih dokumen untuk pratinjau langsung
                    </span>
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {allAttachments.map((att, idx) => {
                      const ext = getFileExtension(att.name).toUpperCase() || 'FILE';
                      const isActive = idx === activeFileIdx;
                      return (
                        <button
                          key={`${att.storageKey || att.name}-${idx}`}
                          type="button"
                          onClick={() => setActiveFileIdx(idx)}
                          className={cn(
                            'shrink-0 inline-flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-xl border text-left transition-colors cursor-pointer max-w-[260px]',
                            isActive
                              ? 'bg-[#142B50] text-white border-[#142B50] shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          )}
                        >
                          {getAttachmentIcon(att)}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{att.name}</p>
                            <p
                              className={cn(
                                'text-[10px]',
                                isActive ? 'text-blue-200' : 'text-slate-400'
                              )}
                            >
                              {ext} • {att.size}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Active Document Viewer */}
              {activeFileCategory === 'ppt' ? (
                <div className="space-y-2.5">
                  <PptSlideViewer key={activeFile.storageKey || activeFile.name} attachment={activeFile} />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
                    <span>
                      Gunakan tombol <strong>Sebelumnya / Berikutnya</strong> atau panah keyboard (← / →) untuk berpindah slide.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownload(activeFile)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-[#142B50] hover:underline font-medium cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Unduh file asli ({activeFile.size})</span>
                    </button>
                  </div>
                </div>
              ) : activeFileCategory === 'doc' ? (
                <div className="space-y-2.5">
                  <DocxDocumentViewer key={activeFile.storageKey || activeFile.name} attachment={activeFile} />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
                    <span>
                      Gulir untuk membaca halaman dokumen, gunakan kontrol zoom, atau klik layar penuh.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownload(activeFile)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-[#142B50] hover:underline font-medium cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Unduh file asli ({activeFile.size})</span>
                    </button>
                  </div>
                </div>
              ) : activeFileCategory === 'excel' ? (
                <div className="space-y-2.5">
                  <ExcelSheetViewer key={activeFile.storageKey || activeFile.name} attachment={activeFile} />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-1">
                    <span>
                      Pilih tab sheet di bawah, gunakan tombol <strong>Cari</strong> untuk menyorot sel, atau buka layar penuh.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownload(activeFile)}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-[#142B50] hover:underline font-medium cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Unduh file asli ({activeFile.size})</span>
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
                          {activeFile.name}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 uppercase">
                          {activeFileCategory || 'Dokumen'} • {activeFile.size}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {activeFileCategory === 'pdf' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewAttachment(activeFile)}
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                        >
                          Pratinjau PDF
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleDownload(activeFile)}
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
                        title={activeFile.name}
                        className="w-full h-[520px] bg-white"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Embedded Videos (YouTube / Google Drive) & External Articles */}
          {allLinks.length > 0 && (
            <div className="space-y-4">
              {allLinks.length > 1 && (
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                  <Video className="w-4 h-4 text-[#142B50]" aria-hidden="true" />
                  <span>Media Tautan ({allLinks.length} tautan)</span>
                </div>
              )}
              {allLinks.map((linkItem, idx) => {
                const parsed = parseMediaUrl(linkItem.url);
                const heading =
                  linkItem.title ||
                  (allLinks.length > 1
                    ? `${parsed.label} #${idx + 1}`
                    : material.title);

                return (
                  <div key={linkItem.id} className="space-y-1.5">
                    {allLinks.length > 1 && (
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        {parsed.kind === 'youtube' || parsed.kind === 'gdrive' ? (
                          <Video className="w-3.5 h-3.5 text-[#142B50]" aria-hidden="true" />
                        ) : (
                          <Globe className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                        )}
                        <span>{heading}</span>
                      </div>
                    )}
                    <MediaEmbed url={linkItem.url} title={heading} />
                  </div>
                );
              })}
            </div>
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

      {/* Document Preview Modal */}
      <FilePreviewModal
        isOpen={!!previewAttachment}
        onClose={() => setPreviewAttachment(null)}
        attachment={previewAttachment}
        title={`Pratinjau Dokumen: ${previewAttachment?.name || ''}`}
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
