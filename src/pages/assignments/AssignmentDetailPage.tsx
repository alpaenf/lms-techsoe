import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Clock,
  CheckCircle2,
  Upload,
  FileText,
  Edit3,
  Video,
  Eye,
  Download,
  ExternalLink,
  AlertCircle,
  X,
  ShieldCheck,
  Pencil,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { AssignmentSubmission, FileAttachment } from '../../types';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { MediaEmbed } from '../../components/common/MediaEmbed';
import { FilePreviewModal } from '../../components/common/FilePreviewModal';
import {
  DOCUMENT_EXTENSIONS,
  MAX_UPLOAD_SIZE_MB,
  SUBMISSION_FILE_EXTENSIONS,
  parseMediaUrl,
  validateFileUpload,
} from '../../utils/media';
import { saveUploadedFile, triggerAttachmentDownload } from '../../utils/fileStorage';

export const AssignmentDetailPage: React.FC = () => {
  const { assignmentId } = useParams<{ assignmentId: string }>();
  const {
    assignments,
    submissions,
    submitAssignment,
    gradeSubmission,
    updateAssignment,
    currentUser,
  } = useStore();

  const assignment = assignments.find((a) => a.id === assignmentId) || assignments[0];
  const assignmentSubmissions = submissions.filter((s) => s.assignmentId === assignment.id);
  const mySubmission = assignmentSubmissions.find((s) => s.studentId === currentUser.id);

  const isStudent = currentUser.role === 'siswa';
  const isTeacher = currentUser.role === 'guru';
  const isSupervisor = currentUser.role === 'admin' || currentUser.role === 'kepala';

  const expectedType = assignment.submissionType || 'both';
  const allowFile = expectedType === 'file' || expectedType === 'both';
  const allowVideo = expectedType === 'video' || expectedType === 'both';

  // Student form state
  const [studentNotes, setStudentNotes] = useState('');
  const [uploadedFile, setUploadedFile] = useState<FileAttachment | undefined>(undefined);
  const [videoUrlInput, setVideoUrlInput] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [videoError, setVideoError] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  // Preview modals (File & Video)
  const [previewAttachment, setPreviewAttachment] = useState<FileAttachment | null>(null);
  const [previewSubmission, setPreviewSubmission] = useState<AssignmentSubmission | null>(null);

  // Teacher edit assignment media modal
  const [isEditTaskModalOpen, setIsEditTaskModalOpen] = useState(false);
  const [editAttachments, setEditAttachments] = useState<FileAttachment[]>([]);
  const [editVideoUrl, setEditVideoUrl] = useState('');
  const [editUploadError, setEditUploadError] = useState('');
  const [editVideoError, setEditVideoError] = useState('');
  const [isEditUploading, setIsEditUploading] = useState(false);

  // Teacher grading modal state
  const [gradingModalOpen, setGradingModalOpen] = useState(false);
  const [selectedSubmId, setSelectedSubmId] = useState<string | null>(null);
  const [scoreInput, setScoreInput] = useState<number>(90);
  const [feedbackInput, setFeedbackInput] = useState('Pengerjaan rapi dan logika algoritma terstruktur dengan baik.');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError('');
    const validation = validateFileUpload(file, SUBMISSION_FILE_EXTENSIONS, MAX_UPLOAD_SIZE_MB);
    if (!validation.valid) {
      setUploadError(validation.error || 'Berkas tidak valid.');
      e.target.value = '';
      return;
    }

    setIsUploading(true);
    try {
      const saved = await saveUploadedFile(file, 'submissions');
      setUploadedFile(saved);
    } catch {
      setUploadError('Gagal menyimpan berkas. Silakan coba lagi.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError('');
    setVideoError('');

    let cleanedVideoUrl: string | undefined = undefined;
    if (videoUrlInput.trim()) {
      const parsed = parseMediaUrl(videoUrlInput);
      if (parsed.kind !== 'youtube' && parsed.kind !== 'gdrive') {
        setVideoError('Masukkan tautan video YouTube atau Google Drive yang valid.');
        return;
      }
      cleanedVideoUrl = parsed.externalUrl;
    }

    if (expectedType === 'file' && !uploadedFile) {
      setUploadError('Tugas ini wajib melampirkan dokumen/foto (.pdf, .doc, .docx, .ppt, .pptx, .jpg, .jpeg, .png, maks. 10MB).');
      return;
    }

    if (expectedType === 'video' && !cleanedVideoUrl) {
      setVideoError('Tugas ini wajib menyertakan tautan video YouTube atau Google Drive.');
      return;
    }

    if (expectedType === 'both' && !uploadedFile && !cleanedVideoUrl) {
      setUploadError('Harap unggah minimal satu berkas dokumen/foto atau tempel tautan video tugas.');
      return;
    }

    submitAssignment(assignment.id, studentNotes.trim() || undefined, uploadedFile, cleanedVideoUrl);
    triggerToast('Tugas Anda berhasil diserahkan kepada guru pengampu.');
  };

  const handleOpenGrading = (submId: string, currentScore?: number, currentFeedback?: string) => {
    setSelectedSubmId(submId);
    setScoreInput(currentScore || 90);
    setFeedbackInput(currentFeedback || 'Sangat baik. Pertahankan prestasimu!');
    setGradingModalOpen(true);
  };

  const handleSaveGrade = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubmId) return;

    gradeSubmission(selectedSubmId, Number(scoreInput), feedbackInput);
    setGradingModalOpen(false);
    triggerToast(`Nilai ${scoreInput} dan feedback telah berhasil disimpan.`);
  };

  const handleDownloadAttachment = async (att?: FileAttachment) => {
    const ok = await triggerAttachmentDownload(att);
    if (!ok) {
      triggerToast('Ini adalah data contoh bawaan. Unggah file asli agar bisa diunduh.');
    }
  };

  const handleOpenEditTaskMedia = () => {
    setEditAttachments(assignment.attachments || []);
    setEditVideoUrl(assignment.videoUrl || '');
    setEditUploadError('');
    setEditVideoError('');
    setIsEditTaskModalOpen(true);
  };

  const handleEditTaskFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setEditUploadError('');
    const validation = validateFileUpload(file, DOCUMENT_EXTENSIONS, MAX_UPLOAD_SIZE_MB);
    if (!validation.valid) {
      setEditUploadError(validation.error || 'Format dokumen tidak valid.');
      e.target.value = '';
      return;
    }

    setIsEditUploading(true);
    try {
      const saved = await saveUploadedFile(file, 'assignments');
      setEditAttachments((prev) => [...prev, saved]);
    } catch {
      setEditUploadError('Gagal menyimpan dokumen soal.');
    } finally {
      setIsEditUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveTaskMedia = (e: React.FormEvent) => {
    e.preventDefault();
    setEditVideoError('');

    let cleanedUrl: string | undefined = undefined;
    if (editVideoUrl.trim()) {
      const parsed = parseMediaUrl(editVideoUrl);
      if (parsed.kind !== 'youtube' && parsed.kind !== 'gdrive') {
        setEditVideoError('Masukkan tautan video YouTube atau Google Drive yang valid.');
        return;
      }
      cleanedUrl = parsed.externalUrl;
    }

    updateAssignment(assignment.id, {
      attachments: editAttachments.length > 0 ? editAttachments : undefined,
      videoUrl: cleanedUrl,
    });
    setIsEditTaskModalOpen(false);
    triggerToast('Lampiran dokumen & tautan video soal berhasil diperbarui.');
  };

  const parsedVideoPreview = videoUrlInput.trim() ? parseMediaUrl(videoUrlInput) : null;

  const expectedLabel =
    expectedType === 'video'
      ? 'Tautan Video (YouTube / Google Drive)'
      : expectedType === 'file'
      ? 'Unggah Dokumen / Foto'
      : 'Dokumen/Foto atau Tautan Video (Keduanya)';

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#142B50] text-white px-4 py-3 rounded-xl shadow-modal flex items-center gap-2.5 text-xs max-w-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <Breadcrumb
        items={[
          { label: 'Tugas Siswa', href: '/assignments' },
          { label: assignment.title },
        ]}
      />

      {/* Assignment Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">{assignment.subjectName}</Badge>
            <span className="text-xs text-slate-500 font-medium">{assignment.className}</span>
            <Badge variant="default" size="sm">Format: {expectedLabel}</Badge>
            {isSupervisor && (
              <Badge variant="default" size="sm">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Supervisi Read-Only
                </span>
              </Badge>
            )}
          </div>
          <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-3 py-1 rounded-full flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            Tenggat: {new Date(assignment.dueDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })} WIB
          </span>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          {assignment.title}
        </h1>

        <p className="text-xs sm:text-sm text-slate-600 mt-2 leading-relaxed">
          {assignment.description}
        </p>

        {/* Instructions */}
        <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="font-bold text-slate-900">Petunjuk Pengerjaan:</span>
            {isTeacher && (
              <button
                type="button"
                onClick={handleOpenEditTaskMedia}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#142B50] hover:underline cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
                <span>Kelola Dokumen / Video Soal</span>
              </button>
            )}
          </div>
          <ul className="list-disc list-inside space-y-1 text-slate-600">
            {assignment.instructions.map((inst, idx) => (
              <li key={idx}>{inst}</li>
            ))}
          </ul>
        </div>

        {/* Teacher-Attached Question Documents & Video */}
        {(assignment.attachments?.length || assignment.videoUrl) && (
          <div className="mt-5 space-y-3">
            {assignment.attachments && assignment.attachments.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-800 block">
                  Lampiran Dokumen Soal dari Guru:
                </span>
                {assignment.attachments.map((att, idx) => (
                  <div
                    key={att.storageKey || idx}
                    className="p-3 rounded-xl bg-[#F5F7FB] border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#142B50] shrink-0" />
                      <span className="font-semibold text-slate-900 truncate">{att.name}</span>
                      <span className="text-slate-500 shrink-0">({att.size})</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPreviewAttachment(att)}
                        leftIcon={<Eye className="w-3.5 h-3.5" />}
                        className="bg-white"
                      >
                        Pratinjau
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleDownloadAttachment(att)}
                        leftIcon={<Download className="w-3.5 h-3.5" />}
                      >
                        Unduh
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {assignment.videoUrl && (
              <div className="p-4 rounded-xl bg-[#F5F7FB] border border-slate-200">
                <MediaEmbed url={assignment.videoUrl} title={`Video Soal: ${assignment.title}`} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* STUDENT VIEW: Submission Form or Submission Status */}
      {isStudent && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 sm:p-6">
          <h2 className="text-sm font-bold text-slate-900 mb-1">
            Pengumpulan Tugas Anda
          </h2>
          <p className="text-xs text-slate-500 mb-5">
            Metode yang diharapkan guru: <strong>{expectedLabel}</strong>.
          </p>

          {mySubmission ? (
            <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Status: Berhasil Diserahkan
                </span>
                <span className="text-[11px] text-slate-500">
                  Waktu: {new Date(mySubmission.submittedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} WIB
                </span>
              </div>

              {mySubmission.fileAttachment && (
                <div className="p-3 bg-white rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#142B50] shrink-0" />
                    <span className="font-semibold text-slate-800 truncate">
                      {mySubmission.fileAttachment.name}
                    </span>
                    <span className="text-slate-400 shrink-0">({mySubmission.fileAttachment.size})</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPreviewAttachment(mySubmission.fileAttachment || null)}
                      leftIcon={<Eye className="w-3.5 h-3.5" />}
                    >
                      Pratinjau
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDownloadAttachment(mySubmission.fileAttachment)}
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                    >
                      Unduh
                    </Button>
                  </div>
                </div>
              )}

              {mySubmission.videoUrl && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-200">
                  <MediaEmbed url={mySubmission.videoUrl} title="Video Tugas Siswa" />
                </div>
              )}

              {mySubmission.studentNotes && (
                <p className="text-xs text-slate-600 italic">
                  Catatan Anda: "{mySubmission.studentNotes}"
                </p>
              )}

              {/* Teacher Grading Feedback if graded */}
              {mySubmission.status === 'graded' && (
                <div className="mt-4 p-4 rounded-xl bg-white border border-emerald-300 shadow-sm space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                      Hasil Evaluasi Guru
                    </span>
                    <span className="text-lg font-bold text-emerald-600">
                      Nilai: {mySubmission.score} / 100
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <strong>Feedback Guru:</strong> "{mySubmission.feedback}"
                  </p>
                  <p className="text-[10px] text-slate-400 text-right">
                    Dinilai oleh: {mySubmission.gradedByTeacherName || 'Guru Pengampu'}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleStudentSubmit} className="space-y-5">
              {/* Option 1: Unggah Dokumen / Foto */}
              {allowFile && (
                <div className="space-y-2">
                  <label htmlFor="subm-file-input" className="block text-xs font-bold text-slate-800">
                    1. Unggah Dokumen / Foto {expectedType === 'file' ? '(Wajib)' : '(Opsional)'}
                  </label>
                  <div className="p-5 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/60 text-center space-y-2">
                    <Upload className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
                    <div className="text-xs text-slate-600">
                      <label
                        htmlFor="subm-file-input"
                        className="font-bold text-[#142B50] hover:underline cursor-pointer"
                      >
                        Pilih berkas dari perangkat
                      </label>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Format didukung: .pdf, .doc, .docx, .ppt, .pptx, .xls, .xlsx, .jpg, .jpeg, .png (maksimal {MAX_UPLOAD_SIZE_MB} MB)
                      </p>
                    </div>
                    <input
                      id="subm-file-input"
                      type="file"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                    {isUploading && (
                      <p className="text-xs text-slate-500">Menyimpan berkas...</p>
                    )}
                  </div>

                  {uploadedFile && (
                    <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-semibold text-emerald-900 truncate">{uploadedFile.name}</span>
                        <span className="text-emerald-700 shrink-0">({uploadedFile.size})</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewAttachment(uploadedFile)}
                          className="text-[#142B50] hover:underline px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          Pratinjau
                        </button>
                        <button
                          type="button"
                          onClick={() => setUploadedFile(undefined)}
                          className="text-emerald-700 hover:text-red-600 p-1 rounded cursor-pointer"
                          aria-label="Hapus file yang dipilih"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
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

              {/* Option 2: Tautan Video (YouTube / Google Drive) */}
              {allowVideo && (
                <div className="space-y-2.5">
                  <label htmlFor="subm-video-url" className="block text-xs font-bold text-slate-800">
                    {allowFile ? '2. ' : ''}Tautan Video Tugas (YouTube atau Google Drive) {expectedType === 'video' ? '(Wajib)' : '(Opsional)'}
                  </label>
                  <div className="relative">
                    <Video className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                    <input
                      id="subm-video-url"
                      type="url"
                      value={videoUrlInput}
                      onChange={(e) => {
                        setVideoUrlInput(e.target.value);
                        setVideoError('');
                      }}
                      placeholder="https://www.youtube.com/watch?v=... atau https://drive.google.com/file/d/.../view"
                      className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Link YouTube biasa dan Google Drive (/view) otomatis dikonversi menjadi preview video di bawah sebelum dikirim.
                  </p>
                  {videoError && (
                    <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{videoError}</span>
                    </p>
                  )}
                  {parsedVideoPreview && (parsedVideoPreview.kind === 'youtube' || parsedVideoPreview.kind === 'gdrive') && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <MediaEmbed url={videoUrlInput} title="Preview Video Tugas" compact />
                    </div>
                  )}
                  {parsedVideoPreview && parsedVideoPreview.kind === 'invalid' && (
                    <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>Format URL tidak valid. Pastikan diawali https://</span>
                    </p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="subm-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                  Catatan Siswa (Opsional)
                </label>
                <textarea
                  id="subm-notes"
                  rows={2}
                  value={studentNotes}
                  onChange={(e) => setStudentNotes(e.target.value)}
                  placeholder="Tuliskan catatan pengerjaan bila diperlukan..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" variant="primary" size="md" disabled={isUploading}>
                  Kumpulkan Tugas Sekarang
                </Button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TEACHER / ADMIN / PRINCIPAL VIEW: Submissions Table & Review */}
      {!isStudent && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Rekap Pengumpulan Siswa ({assignmentSubmissions.length} Terkumpul)
              </h2>
              <p className="text-xs text-slate-500">
                {isSupervisor
                  ? 'Akses supervisi read-only: pratinjau dokumen, foto, dan pemutar video tugas siswa.'
                  : 'Periksa lampiran dokumen/foto atau putar tautan video siswa lalu berikan skor dan feedback.'}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                  <th className="py-3 px-4">Nama Siswa</th>
                  <th className="py-3 px-4">NISN</th>
                  <th className="py-3 px-4">Lampiran / Video</th>
                  <th className="py-3 px-4">Waktu Penyerahan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Nilai</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignmentSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Belum ada siswa yang mengumpulkan tugas ini.
                    </td>
                  </tr>
                ) : (
                  assignmentSubmissions.map((subm) => (
                    <tr key={subm.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {subm.studentName}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {subm.studentNis}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {subm.fileAttachment && (
                            <button
                              type="button"
                              onClick={() => setPreviewAttachment(subm.fileAttachment || null)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF0F8] text-[#142B50] font-semibold text-[11px] hover:bg-blue-100 cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Pratinjau File</span>
                            </button>
                          )}
                          {subm.fileAttachment && (
                            <button
                              type="button"
                              onClick={() => handleDownloadAttachment(subm.fileAttachment)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 font-semibold text-[11px] hover:bg-slate-100 cursor-pointer"
                              aria-label={`Unduh berkas ${subm.studentName}`}
                            >
                              <Download className="w-3 h-3" />
                            </button>
                          )}
                          {subm.videoUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewSubmission(subm)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-white font-semibold text-[11px] hover:bg-slate-900 cursor-pointer"
                            >
                              <Video className="w-3 h-3" />
                              <span>Putar Video</span>
                            </button>
                          )}
                          {!subm.fileAttachment && !subm.videoUrl && (
                            <span className="text-slate-400">-</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {new Date(subm.submittedAt).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        WIB
                      </td>
                      <td className="py-3 px-4">
                        {subm.status === 'graded' ? (
                          <Badge variant="success">Sudah Dinilai</Badge>
                        ) : (
                          <Badge variant="warning">Menunggu Nilai</Badge>
                        )}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {subm.status === 'graded' ? `${subm.score} / 100` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {isTeacher ? (
                          <Button
                            variant={subm.status === 'graded' ? 'outline' : 'primary'}
                            size="sm"
                            onClick={() => handleOpenGrading(subm.id, subm.score, subm.feedback)}
                            leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                          >
                            {subm.status === 'graded' ? 'Edit Nilai' : 'Beri Nilai'}
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPreviewSubmission(subm)}
                            leftIcon={<Eye className="w-3.5 h-3.5" />}
                          >
                            Tinjau Detail
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      <FilePreviewModal
        isOpen={!!previewAttachment}
        onClose={() => setPreviewAttachment(null)}
        attachment={previewAttachment}
      />

      {/* Submission Detail & Video Player Modal */}
      <Modal
        isOpen={!!previewSubmission}
        onClose={() => setPreviewSubmission(null)}
        title={previewSubmission ? `Pengumpulan: ${previewSubmission.studentName}` : 'Detail Pengumpulan'}
        description={previewSubmission ? `NISN: ${previewSubmission.studentNis}` : ''}
        maxWidth="2xl"
        footer={
          <Button variant="primary" size="sm" onClick={() => setPreviewSubmission(null)}>
            Tutup
          </Button>
        }
      >
        {previewSubmission && (
          <div className="space-y-4">
            {previewSubmission.videoUrl && (
              <MediaEmbed
                url={previewSubmission.videoUrl}
                title={`Video Tugas ${previewSubmission.studentName}`}
              />
            )}

            {previewSubmission.fileAttachment && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#142B50] shrink-0" />
                  <span className="font-semibold text-slate-900 truncate">
                    {previewSubmission.fileAttachment.name}
                  </span>
                  <span className="text-slate-500">({previewSubmission.fileAttachment.size})</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPreviewAttachment(previewSubmission.fileAttachment || null)}
                    leftIcon={<Eye className="w-3.5 h-3.5" />}
                  >
                    Pratinjau
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleDownloadAttachment(previewSubmission.fileAttachment)}
                    leftIcon={<Download className="w-3.5 h-3.5" />}
                  >
                    Unduh
                  </Button>
                </div>
              </div>
            )}

            {previewSubmission.studentNotes && (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <span className="font-bold block mb-0.5 text-slate-900">Catatan Siswa:</span>
                {previewSubmission.studentNotes}
              </div>
            )}

            {previewSubmission.videoUrl && (
              <div className="flex justify-end">
                <a
                  href={previewSubmission.videoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#142B50] hover:underline"
                >
                  <span>Buka Tautan Video di Tab Baru</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Kelola Lampiran Dokumen & Video Soal (Guru) */}
      <Modal
        isOpen={isEditTaskModalOpen}
        onClose={() => setIsEditTaskModalOpen(false)}
        title="Kelola Dokumen & Video Soal"
        description="Tambahkan atau ubah lampiran berkas soal dan tautan video YouTube/Google Drive."
        maxWidth="2xl"
      >
        <form onSubmit={handleSaveTaskMedia} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="edit-asg-doc" className="block text-xs font-semibold text-slate-700">
              Lampiran Dokumen Soal (.pdf, .doc, .docx, .ppt, .pptx, .xls, .xlsx, maks. {MAX_UPLOAD_SIZE_MB}MB)
            </label>
            <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 text-center space-y-1">
              <Upload className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
              <div className="text-xs text-slate-600">
                <label htmlFor="edit-asg-doc" className="font-bold text-[#142B50] hover:underline cursor-pointer">
                  Tambah dokumen soal
                </label>
              </div>
              <input
                id="edit-asg-doc"
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx"
                onChange={handleEditTaskFileChange}
                className="sr-only"
              />
              {isEditUploading && <p className="text-[11px] text-slate-500">Menyimpan berkas...</p>}
            </div>

            {editAttachments.map((att, idx) => (
              <div
                key={att.storageKey || idx}
                className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="font-semibold text-emerald-900 truncate">{att.name}</span>
                  <span className="text-emerald-700 shrink-0">({att.size})</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-emerald-700 hover:text-red-600 p-1 rounded cursor-pointer"
                  aria-label={`Hapus lampiran ${att.name}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}

            {editUploadError && (
              <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editUploadError}</span>
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="edit-asg-video" className="block text-xs font-semibold text-slate-700">
              Tautan Video Soal / Petunjuk (YouTube atau Google Drive)
            </label>
            <input
              id="edit-asg-video"
              type="url"
              value={editVideoUrl}
              onChange={(e) => {
                setEditVideoUrl(e.target.value);
                setEditVideoError('');
              }}
              placeholder="https://www.youtube.com/watch?v=... atau https://drive.google.com/file/d/.../view"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
            {editVideoError && (
              <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editVideoError}</span>
              </p>
            )}
            {editVideoUrl.trim() && (
              <MediaEmbed url={editVideoUrl} title="Pratinjau Video Soal" compact />
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsEditTaskModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isEditUploading}>
              Simpan Lampiran
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Penilaian Guru */}
      <Modal
        isOpen={gradingModalOpen}
        onClose={() => setGradingModalOpen(false)}
        title="Penilaian Tugas Siswa"
        description="Masukkan skor angka dan catatan konstruktif untuk siswa."
      >
        <form onSubmit={handleSaveGrade} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Skor Nilai (Skala 0 sampai 100)
            </label>
            <input
              type="number"
              value={scoreInput}
              onChange={(e) => setScoreInput(Number(e.target.value))}
              min={0}
              max={100}
              required
              className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50] focus:outline-none font-bold text-base"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Catatan Feedback & Rekomendasi Guru
            </label>
            <textarea
              rows={3}
              value={feedbackInput}
              onChange={(e) => setFeedbackInput(e.target.value)}
              required
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50] focus:outline-none"
              placeholder="Berikan masukan edukatif bagi siswa..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setGradingModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm">
              Simpan Nilai & Feedback
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
