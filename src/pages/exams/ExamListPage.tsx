import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Play,
  Square,
  RotateCcw,
  Users,
  Eye,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Lock,
  PlusCircle,
  BookOpen,
  Award,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { CBTExam } from '../../types';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { MediaEmbed } from '../../components/common/MediaEmbed';

export const ExamListPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    exams,
    examAttempts,
    questionBank,
    users,
    classes,
    subjects,
    currentUser,
    startExamSession,
    finishExamSession,
    resetExamSession,
    regenerateExamToken,
    addExam,
  } = useStore();

  const isStudent = currentUser.role === 'siswa';
  const isParent = currentUser.role === 'orangtua';
  const isTeacher = currentUser.role === 'guru';
  const isAdmin = currentUser.role === 'admin';
  const isPrincipal = currentUser.role === 'kepala';
  const canControlSession = isTeacher || isAdmin;
  const isStaff = isTeacher || isAdmin || isPrincipal;

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [copiedExamId, setCopiedExamId] = useState<string | null>(null);

  // Student token verification modal
  const [tokenModalExam, setTokenModalExam] = useState<CBTExam | null>(null);
  const [inputToken, setInputToken] = useState('');
  const [tokenError, setTokenError] = useState('');

  // Teacher monitoring & question preview modals
  const [monitorExam, setMonitorExam] = useState<CBTExam | null>(null);
  const [previewExam, setPreviewExam] = useState<CBTExam | null>(null);

  // Create new CBT exam session modal (Guru / Admin)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubjectId, setNewSubjectId] = useState(subjects[0]?.id || 'subj-info-xi');
  const [newClassId, setNewClassId] = useState(classes[0]?.id || 'class-xi-mipa-1');
  const [newDuration, setNewDuration] = useState(45);
  const [newPassingScore, setNewPassingScore] = useState(75);
  const [newDesc, setNewDesc] = useState('');

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const handleCopyToken = (exam: CBTExam) => {
    navigator.clipboard?.writeText(exam.accessToken);
    setCopiedExamId(exam.id);
    triggerToast(`Token ujian disalin: ${exam.accessToken}`);
    setTimeout(() => setCopiedExamId(null), 2000);
  };

  const handleStartExam = (exam: CBTExam) => {
    startExamSession(exam.id);
    triggerToast(`Sesi CBT "${exam.title}" telah dimulai. Siswa sekarang dapat masuk menggunakan token ${exam.accessToken}.`);
  };

  const handleFinishExam = (exam: CBTExam) => {
    finishExamSession(exam.id);
    triggerToast(`Sesi CBT "${exam.title}" telah diakhiri dan ditutup untuk peserta.`);
  };

  const handleResetExam = (exam: CBTExam) => {
    resetExamSession(exam.id);
    triggerToast(`Sesi CBT "${exam.title}" dikembalikan ke status Menunggu Dimulai.`);
  };

  const handleOpenTokenModal = (exam: CBTExam) => {
    setTokenModalExam(exam);
    setInputToken('');
    setTokenError('');
  };

  const handleVerifyStudentToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenModalExam) return;

    const cleaned = inputToken.trim().toUpperCase();
    if (!cleaned) {
      setTokenError('Masukkan token ujian yang dibagikan guru pengampu.');
      return;
    }
    if (cleaned !== tokenModalExam.accessToken.toUpperCase()) {
      setTokenError('Token tidak sesuai. Periksa kembali token dari guru di depan kelas.');
      return;
    }

    const targetId = tokenModalExam.id;
    setTokenModalExam(null);
    setInputToken('');
    setTokenError('');
    navigate(`/exams/${targetId}`);
  };

  const handleCreateExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const selectedSubj = subjects.find((s) => s.id === newSubjectId) || subjects[0];
    const selectedCls = classes.find((c) => c.id === newClassId) || classes[0];
    const baseQuestions = questionBank.length > 0 ? questionBank : exams[0]?.questions || [];
    const prefix = (selectedSubj?.name || 'CBT').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
    const randomNum = Math.floor(1000 + Math.random() * 9000);

    addExam({
      subjectId: selectedSubj?.id || 'subj-info-xi',
      subjectName: selectedSubj?.name || 'Informatika',
      classId: selectedCls?.id || 'class-xi-mipa-1',
      className: selectedCls?.name || 'XI MIPA 1',
      title: newTitle.trim(),
      description:
        newDesc.trim() ||
        'Evaluasi pembelajaran berbasis komputer (CBT) dengan penilaian objektif otomatis dan pengawasan sesi guru.',
      durationMinutes: Number(newDuration) || 45,
      totalQuestions: baseQuestions.length,
      passingScore: Number(newPassingScore) || 75,
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 86400000).toISOString(),
      isRandomized: true,
      status: 'waiting',
      accessToken: `${prefix}-${randomNum}`,
      questions: baseQuestions,
    });

    setNewTitle('');
    setNewDesc('');
    setIsCreateModalOpen(false);
    triggerToast('Sesi ujian CBT baru berhasil dibuat dengan status Menunggu Dimulai.');
  };

  // Summary metrics
  const activeCount = exams.filter((e) => e.status === 'active').length;
  const waitingCount = exams.filter((e) => e.status === 'waiting').length;
  const finishedCount = exams.filter((e) => e.status === 'finished').length;

  // Target student for parent read-only monitoring
  const parentChildId = currentUser.childStudentId || 'user-siswa-1';
  const parentChild = users.find((u) => u.id === parentChildId);

  const renderStatusBadge = (status: CBTExam['status']) => {
    if (status === 'active') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
          Sedang Berlangsung
        </span>
      );
    }
    if (status === 'finished') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
          Sesi Selesai
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
        Menunggu Dimulai
      </span>
    );
  };

  // Helper to get student roster for monitoring modal
  const getMonitorRows = (exam: CBTExam) => {
    const classStudents = users.filter((u) => u.role === 'siswa' && u.className === exam.className);
    const attemptsForExam = examAttempts.filter((a) => a.examId === exam.id);

    return classStudents.map((student) => {
      const attempt = attemptsForExam.find((a) => a.studentId === student.id);
      return {
        student,
        attempt,
      };
    });
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#142B50] text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs max-w-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <Breadcrumb
        items={[
          { label: 'Evaluasi', href: '/exams' },
          { label: isStaff ? 'Kontrol Sesi Ujian CBT' : 'Ujian Online CBT' },
        ]}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            {isStaff
              ? 'Kontrol & Pengawasan Sesi Ujian CBT'
              : isParent
              ? 'Jadwal & Hasil Ujian CBT Ananda'
              : 'Ujian Online & Kuis Berbasis Komputer (CBT)'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {isStaff
              ? 'Guru pengampu memulai dan menutup sesi ujian, mengelola token akses kelas, meninjau soal, serta memantau nilai siswa.'
              : isParent
              ? `Pemantauan status ujian dan perolehan nilai CBT ananda ${parentChild?.name || 'Ahmad Rizky Pratama'}.`
              : 'Sesi ujian hanya dapat dikerjakan setelah guru pengampu menekan Mulai Sesi Ujian dan membagikan token akses.'}
          </p>
        </div>

        {/* Staff-only header actions (Students/Parents never see Bank Soal or Create Exam) */}
        {isStaff && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/question-bank')}
              leftIcon={<FileText className="w-4 h-4" />}
            >
              Kelola Bank Soal
            </Button>
            {canControlSession && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setIsCreateModalOpen(true)}
                leftIcon={<PlusCircle className="w-4 h-4" />}
              >
                Buat Sesi Ujian
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Role Context Info Strip for Staff */}
      {isStaff && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Sesi CBT
            </span>
            <div className="text-2xl font-extrabold text-[#142B50] mt-1">{exams.length}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">Terdaftar semester ini</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Sedang Berlangsung
            </span>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">{activeCount}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">Terbuka untuk siswa</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Menunggu Dimulai
            </span>
            <div className="text-2xl font-extrabold text-amber-700 mt-1">{waitingCount}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">Belum dibuka guru</p>
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Pengumpulan
            </span>
            <div className="text-2xl font-extrabold text-[#142B50] mt-1">
              {examAttempts.length}
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {finishedCount} sesi telah ditutup
            </p>
          </div>
        </div>
      )}

      {/* Exams List */}
      <div className="space-y-4">
        {exams.map((exam) => {
          const attemptsForExam = examAttempts.filter((a) => a.examId === exam.id);
          const classStudentsCount = users.filter(
            (u) => u.role === 'siswa' && u.className === exam.className
          ).length;
          const avgScore =
            attemptsForExam.length > 0
              ? Math.round(
                  attemptsForExam.reduce((acc, a) => acc + a.score, 0) / attemptsForExam.length
                )
              : null;

          // Student or parent child attempt
          const targetStudentId = isParent ? parentChildId : currentUser.id;
          const studentAttempt = attemptsForExam.find((a) => a.studentId === targetStudentId);

          return (
            <div
              key={exam.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-2xs hover:border-slate-300 transition-all space-y-5"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                {/* Left Info */}
                <div className="space-y-2.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="primary">{exam.subjectName}</Badge>
                    <span className="text-xs text-slate-600 font-semibold bg-slate-100 px-2.5 py-0.5 rounded-md border border-slate-200">
                      Kelas {exam.className}
                    </span>
                    {renderStatusBadge(exam.status)}
                  </div>

                  <h2 className="text-base font-bold text-slate-900">{exam.title}</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">{exam.description}</p>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 pt-1">
                    <span className="flex items-center gap-1 font-medium">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Durasi: {exam.durationMinutes} Menit
                    </span>
                    <span>•</span>
                    <span>{exam.totalQuestions} Butir Soal Objektif</span>
                    <span>•</span>
                    <span>KKM: {exam.passingScore}</span>
                    {isStaff && (
                      <>
                        <span>•</span>
                        <span className="font-semibold text-[#142B50]">
                          Selesai: {attemptsForExam.length} / {classStudentsCount} Siswa
                          {avgScore !== null ? ` (Rata-rata: ${avgScore})` : ''}
                        </span>
                      </>
                    )}
                  </div>

                  {exam.status === 'active' && exam.startedBy && (
                    <p className="text-[11px] text-emerald-700 font-medium">
                      Sesi dimulai oleh {exam.startedBy}
                      {exam.startedAt
                        ? ` pada ${new Date(exam.startedAt).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })} WIB`
                        : ''}
                    </p>
                  )}
                </div>

                {/* Right Action Area: Strictly Separated by Role */}
                <div className="shrink-0 flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end justify-center gap-2.5">
                  {isStaff ? (
                    <>
                      {/* Teacher/Admin Start & Stop Session Controls */}
                      {canControlSession && (
                        <div className="flex flex-wrap items-center gap-2">
                          {exam.status === 'waiting' && (
                            <Button
                              variant="primary"
                              size="md"
                              onClick={() => handleStartExam(exam)}
                              leftIcon={<Play className="w-4 h-4" />}
                            >
                              Mulai Sesi Ujian (Start)
                            </Button>
                          )}

                          {exam.status === 'active' && (
                            <Button
                              variant="danger"
                              size="md"
                              onClick={() => handleFinishExam(exam)}
                              leftIcon={<Square className="w-4 h-4" />}
                            >
                              Akhiri Sesi Ujian
                            </Button>
                          )}

                          {exam.status === 'finished' && (
                            <Button
                              variant="outline"
                              size="md"
                              onClick={() => handleResetExam(exam)}
                              leftIcon={<RotateCcw className="w-4 h-4" />}
                            >
                              Buka Kembali Sesi
                            </Button>
                          )}
                        </div>
                      )}

                      {/* Teacher/Admin/Principal Monitoring & Preview Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setMonitorExam(exam)}
                          leftIcon={<Users className="w-3.5 h-3.5" />}
                        >
                          Pantau Peserta ({attemptsForExam.length})
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewExam(exam)}
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                        >
                          Pratinjau Soal
                        </Button>
                      </div>
                    </>
                  ) : isParent ? (
                    /* Parent Read-Only View */
                    studentAttempt ? (
                      <div className="text-left lg:text-right bg-slate-50 px-4 py-3 rounded-xl border border-slate-200">
                        <span className="text-[10px] text-slate-500 block uppercase font-bold">
                          Nilai CBT Ananda
                        </span>
                        <span
                          className={`text-xl font-extrabold block ${
                            studentAttempt.score >= exam.passingScore
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {studentAttempt.score} / 100
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {studentAttempt.score >= exam.passingScore
                            ? 'Lulus KKM'
                            : 'Perlu Remedial'}
                        </span>
                      </div>
                    ) : (
                      <div className="px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 font-medium">
                        {exam.status === 'waiting'
                          ? 'Menunggu jadwal dimulai guru'
                          : exam.status === 'active'
                          ? 'Ananda belum mengumpulkan ujian'
                          : 'Sesi ujian telah berakhir'}
                      </div>
                    )
                  ) : (
                    /* Student Action View */
                    studentAttempt ? (
                      <div className="text-left lg:text-right bg-emerald-50/60 px-4 py-3 rounded-xl border border-emerald-200">
                        <span className="text-[10px] text-emerald-700 block uppercase font-bold">
                          Ujian Selesai Dikerjakan
                        </span>
                        <span className="text-xl font-extrabold text-[#142B50] block mt-0.5">
                          Nilai: {studentAttempt.score} / 100
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          className="mt-2 bg-white"
                          onClick={() => navigate(`/exams/${exam.id}/result`)}
                        >
                          Lihat Pembahasan
                        </Button>
                      </div>
                    ) : exam.status === 'active' ? (
                      <Button
                        variant="primary"
                        size="md"
                        onClick={() => handleOpenTokenModal(exam)}
                        rightIcon={<ArrowRight className="w-4 h-4" />}
                      >
                        Masuk Ruang Ujian CBT
                      </Button>
                    ) : exam.status === 'waiting' ? (
                      <Button
                        variant="outline"
                        size="md"
                        disabled
                        leftIcon={<Lock className="w-4 h-4" />}
                        className="opacity-70 cursor-not-allowed"
                      >
                        Menunggu Guru Mulai Sesi
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="md"
                        disabled
                        leftIcon={<Lock className="w-4 h-4" />}
                        className="opacity-70 cursor-not-allowed"
                      >
                        Sesi Ujian Ditutup
                      </Button>
                    )
                  )}
                </div>
              </div>

              {/* Staff Token Bar (Visible to Guru / Admin / Principal) */}
              {isStaff && (
                <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/80 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 px-5 sm:px-6 py-3.5 rounded-b-2xl">
                  <div className="flex flex-wrap items-center gap-2.5 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-600 font-semibold">
                      <KeyRound className="w-4 h-4 text-[#142B50]" />
                      Token Akses Siswa:
                    </span>
                    <span className="font-mono font-extrabold tracking-widest text-sm text-[#142B50] bg-white px-3 py-1 rounded-lg border border-slate-200 select-all">
                      {exam.accessToken}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {exam.status === 'active'
                        ? 'Bagikan token ini ke siswa untuk masuk ruang CBT.'
                        : exam.status === 'waiting'
                        ? 'Tekan Mulai Sesi Ujian agar siswa dapat memakai token ini.'
                        : 'Token nonaktif karena sesi telah ditutup.'}
                    </span>
                  </div>

                  {canControlSession && exam.status !== 'finished' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyToken(exam)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                      >
                        {copiedExamId === exam.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                        )}
                        <span>{copiedExamId === exam.id ? 'Tersalin' : 'Salin Token'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          regenerateExamToken(exam.id);
                          triggerToast('Token akses ujian berhasil diperbarui.');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                        <span>Acak Token</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Student Waiting Helper Notice */}
              {isStudent && !studentAttempt && exam.status === 'waiting' && (
                <div className="pt-3 border-t border-slate-100 flex items-start gap-2 text-[11px] text-amber-800 bg-amber-50/70 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 px-5 sm:px-6 py-3 rounded-b-2xl">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Ujian ini berstatus <strong>Menunggu Dimulai</strong>. Tunggu guru pengampu menekan tombol <strong>Mulai Sesi Ujian</strong> dan mengumumkan token kelas.
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* MODAL 1: Student Token Entry before Entering CBT Exam Room */}
      <Modal
        isOpen={!!tokenModalExam}
        onClose={() => setTokenModalExam(null)}
        title="Verifikasi Token Ujian CBT"
        description={
          tokenModalExam
            ? `Masukkan token akses yang diberikan guru untuk mulai mengerjakan "${tokenModalExam.title}".`
            : ''
        }
      >
        {tokenModalExam && (
          <form onSubmit={handleVerifyStudentToken} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Mata Pelajaran</span>
                <span className="font-bold text-slate-900">{tokenModalExam.subjectName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Durasi Pengerjaan</span>
                <span className="font-bold text-slate-900">
                  {tokenModalExam.durationMinutes} Menit ({tokenModalExam.totalQuestions} Soal)
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Peserta</span>
                <span className="font-bold text-slate-900">{currentUser.name}</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="cbt-token-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Token Sesi Ujian dari Guru
              </label>
              <input
                id="cbt-token-input"
                type="text"
                value={inputToken}
                onChange={(e) => {
                  setInputToken(e.target.value.toUpperCase());
                  setTokenError('');
                }}
                placeholder={`Contoh: ${tokenModalExam.accessToken}`}
                autoFocus
                className="w-full px-3.5 py-2.5 text-sm font-mono font-bold tracking-widest uppercase border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#142B50]"
              />
              {tokenError && (
                <p className="text-xs text-red-600 font-medium mt-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{tokenError}</span>
                </p>
              )}

              {/* Helpful quick-fill for prototype demo */}
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                <span>Token aktif di layar guru:</span>
                <button
                  type="button"
                  onClick={() => {
                    setInputToken(tokenModalExam.accessToken);
                    setTokenError('');
                  }}
                  className="font-mono font-bold text-[#142B50] underline hover:text-blue-700 cursor-pointer"
                >
                  Isi Token: {tokenModalExam.accessToken}
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setTokenModalExam(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                Mulai Mengerjakan CBT
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODAL 2: Teacher/Staff Participant & Score Monitoring */}
      <Modal
        isOpen={!!monitorExam}
        onClose={() => setMonitorExam(null)}
        title={monitorExam ? `Monitoring Peserta: ${monitorExam.title}` : 'Monitoring Peserta'}
        description={
          monitorExam
            ? `Kelas ${monitorExam.className} • Status: ${
                monitorExam.status === 'active'
                  ? 'Sedang Berlangsung'
                  : monitorExam.status === 'finished'
                  ? 'Sesi Selesai'
                  : 'Menunggu Dimulai'
              } • Token: ${monitorExam.accessToken}`
            : ''
        }
        maxWidth="2xl"
      >
        {monitorExam && (
          <div className="space-y-4">
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Nama Peserta Didik</th>
                    <th className="py-3 px-4">NISN</th>
                    <th className="py-3 px-4 text-center">Status Pengerjaan</th>
                    <th className="py-3 px-4 text-center">Nilai</th>
                    <th className="py-3 px-4 text-center">Ketuntasan (KKM {monitorExam.passingScore})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {getMonitorRows(monitorExam).map(({ student, attempt }) => {
                    const passed = attempt ? attempt.score >= monitorExam.passingScore : false;
                    return (
                      <tr key={student.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-semibold text-slate-900">{student.name}</td>
                        <td className="py-3 px-4 font-mono text-slate-500">
                          {student.identifierNumber}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {attempt ? (
                            <Badge variant="success" size="sm">
                              Selesai ({Math.max(1, Math.floor(attempt.durationSpentSeconds / 60))} mnt)
                            </Badge>
                          ) : (
                            <Badge variant="default" size="sm">
                              {monitorExam.status === 'active' ? 'Belum Selesai' : 'Belum Mengerjakan'}
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center font-bold text-[#142B50]">
                          {attempt ? `${attempt.score} / 100` : '-'}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {attempt ? (
                            <Badge variant={passed ? 'success' : 'warning'} size="sm">
                              {passed ? 'Lulus KKM' : 'Remedial'}
                            </Badge>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end pt-2 border-t border-slate-100">
              <Button variant="primary" size="sm" onClick={() => setMonitorExam(null)}>
                Tutup Monitoring
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 3: Read-only Question & Answer Key Preview for Guru / Staff */}
      <Modal
        isOpen={!!previewExam}
        onClose={() => setPreviewExam(null)}
        title={previewExam ? `Pratinjau Soal & Kunci: ${previewExam.title}` : 'Pratinjau Soal'}
        description="Mode pratinjau khusus pendidik (read-only). Guru tidak mengerjakan CBT sebagai peserta."
        maxWidth="2xl"
      >
        {previewExam && (
          <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
            {previewExam.questions.map((q, idx) => (
              <div
                key={q.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#142B50] flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    Soal No. {idx + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <Badge variant="success" size="sm">
                      Kunci: {q.correctAnswer}
                    </Badge>
                    <span className="text-slate-500 font-medium">{q.points} Poin</span>
                  </div>
                </div>
                <p className="text-xs sm:text-sm text-slate-900 font-medium leading-relaxed">
                  {q.questionText}
                </p>
                {q.documentAttachment && (
                  <div className="px-3 py-2 rounded-lg bg-white border border-slate-200 text-xs flex items-center gap-2 text-slate-700">
                    <FileText className="w-4 h-4 text-[#142B50] shrink-0" />
                    <span className="font-semibold truncate">{q.documentAttachment.name}</span>
                    <span className="text-slate-400 shrink-0">({q.documentAttachment.size})</span>
                  </div>
                )}
                {q.videoUrl && (
                  <MediaEmbed url={q.videoUrl} title={`Video Soal #${idx + 1}`} compact />
                )}
                <div className="space-y-1">
                  {q.options?.map((opt) => (
                    <div
                      key={opt.key}
                      className={`px-3 py-1.5 rounded-lg text-xs border ${
                        opt.key === q.correctAnswer
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <span className="font-bold mr-1.5">{opt.key}.</span>
                      {opt.text}
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-600 bg-white p-2.5 rounded-lg border border-slate-200">
                  <strong className="text-[#142B50]">Pembahasan: </strong>
                  {q.explanation}
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* MODAL 4: Create New CBT Session (Guru / Admin) */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Buat Sesi Ujian CBT Baru"
        description="Sesi baru akan tersimpan dalam status Menunggu Dimulai hingga guru menekan tombol Mulai Sesi Ujian."
      >
        <form onSubmit={handleCreateExam} className="space-y-4">
          <div>
            <label
              htmlFor="exam-title-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Judul Ujian CBT
            </label>
            <input
              id="exam-title-input"
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Contoh: Ulangan Harian Bab 3: Struktur Data"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="exam-subject-select"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Mata Pelajaran
              </label>
              <select
                id="exam-subject-select"
                value={newSubjectId}
                onChange={(e) => setNewSubjectId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="exam-class-select"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Rombongan Belajar
              </label>
              <select
                id="exam-class-select"
                value={newClassId}
                onChange={(e) => setNewClassId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="exam-duration-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Durasi (Menit)
              </label>
              <input
                id="exam-duration-input"
                type="number"
                min={10}
                max={180}
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label
                htmlFor="exam-kkm-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Passing Grade (KKM)
              </label>
              <input
                id="exam-kkm-input"
                type="number"
                min={50}
                max={100}
                value={newPassingScore}
                onChange={(e) => setNewPassingScore(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="exam-desc-input"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Deskripsi / Petunjuk Singkat
            </label>
            <textarea
              id="exam-desc-input"
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Cakupan materi ujian dan tata tertib pengerjaan..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" leftIcon={<Award className="w-4 h-4" />}>
              Simpan Sesi Ujian
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
