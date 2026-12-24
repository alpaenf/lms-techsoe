import React, { useEffect, useState } from 'react';
import {
  PlusCircle,
  Search,
  CheckCircle2,
  Trash2,
  Pencil,
  Image as ImageIcon,
  Upload,
  AlertCircle,
  X,
} from 'lucide-react';
import { useStore } from '../../store/useStore';
import { CBTQuestion } from '../../types';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Breadcrumb } from '../../components/common/Breadcrumb';
import { IMAGE_EXTENSIONS, MAX_UPLOAD_SIZE_MB, validateFileUpload } from '../../utils/media';
import { getUploadedFileUrl, saveUploadedFile } from '../../utils/fileStorage';

const QuestionImagePreview: React.FC<{
  storageKey?: string;
  imageUrl?: string;
  alt?: string;
  className?: string;
}> = ({ storageKey, imageUrl, alt = 'Gambar pendukung soal', className = 'max-h-56' }) => {
  const [resolvedUrl, setResolvedUrl] = useState('');

  useEffect(() => {
    let active = true;
    if (!storageKey && !imageUrl) {
      setResolvedUrl('');
      return;
    }
    getUploadedFileUrl(storageKey, imageUrl).then((url) => {
      if (active) setResolvedUrl(url);
    });
    return () => {
      active = false;
    };
  }, [storageKey, imageUrl]);

  if (!resolvedUrl) return null;

  return (
    <img
      src={resolvedUrl}
      alt={alt}
      className={`${className} w-auto max-w-full rounded-xl border border-slate-200 object-contain bg-slate-50`}
    />
  );
};

export const QuestionBankPage: React.FC = () => {
  const { questionBank, addBankQuestion, updateBankQuestion, deleteBankQuestion } = useStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<CBTQuestion | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Form states
  const [questionText, setQuestionText] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctKey, setCorrectKey] = useState('A');
  const [points, setPoints] = useState(20);
  const [explanation, setExplanation] = useState('');
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined);
  const [imageStorageKey, setImageStorageKey] = useState<string | undefined>(undefined);
  const [imageName, setImageName] = useState<string | undefined>(undefined);
  const [uploadError, setUploadError] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const triggerToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const resetForm = () => {
    setQuestionText('');
    setOptA('');
    setOptB('');
    setOptC('');
    setOptD('');
    setCorrectKey('A');
    setPoints(20);
    setExplanation('');
    setImageUrl(undefined);
    setImageStorageKey(undefined);
    setImageName(undefined);
    setUploadError('');
  };

  const handleOpenAdd = () => {
    setEditingQuestion(null);
    resetForm();
    setIsModalOpen(true);
  };

  const handleOpenEdit = (q: CBTQuestion) => {
    setEditingQuestion(q);
    setQuestionText(q.questionText);
    setOptA(q.options?.find((o) => o.key === 'A')?.text || '');
    setOptB(q.options?.find((o) => o.key === 'B')?.text || '');
    setOptC(q.options?.find((o) => o.key === 'C')?.text || '');
    setOptD(q.options?.find((o) => o.key === 'D')?.text || '');
    setCorrectKey(q.correctAnswer || 'A');
    setPoints(q.points || 20);
    setExplanation(q.explanation || '');
    setImageUrl(q.imageUrl);
    setImageStorageKey(q.imageStorageKey);
    setImageName(q.imageName);
    setUploadError('');
    setIsModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError('');
    const validation = validateFileUpload(file, IMAGE_EXTENSIONS, MAX_UPLOAD_SIZE_MB);
    if (!validation.valid) {
      setUploadError(validation.error || 'Format gambar tidak didukung.');
      e.target.value = '';
      return;
    }

    setIsUploading(true);
    try {
      const saved = await saveUploadedFile(file, 'question-bank');
      setImageUrl(saved.url);
      setImageStorageKey(saved.storageKey);
      setImageName(saved.name);
    } catch {
      setUploadError('Gagal menyimpan gambar. Silakan coba lagi.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim() || !optA.trim() || !optB.trim()) return;

    const payload: Omit<CBTQuestion, 'id'> = {
      number: editingQuestion ? editingQuestion.number : questionBank.length + 1,
      type: 'multiple_choice',
      questionText: questionText.trim(),
      imageUrl,
      imageStorageKey,
      imageName,
      options: [
        { key: 'A', text: optA.trim() },
        { key: 'B', text: optB.trim() },
        { key: 'C', text: optC.trim() || 'Opsi C' },
        { key: 'D', text: optD.trim() || 'Opsi D' },
      ],
      correctAnswer: correctKey,
      explanation: explanation.trim() || 'Penjelasan materi terstandar.',
      points: Number(points) || 20,
    };

    if (editingQuestion) {
      updateBankQuestion(editingQuestion.id, payload);
      triggerToast('Perubahan butir soal berhasil disimpan.');
    } else {
      addBankQuestion(payload);
      triggerToast('Butir soal baru berhasil disimpan ke Bank Soal.');
    }

    setIsModalOpen(false);
    setEditingQuestion(null);
    resetForm();
  };

  const handleDelete = (id: string) => {
    deleteBankQuestion(id);
    triggerToast('Soal telah dihapus dari bank soal.');
  };

  const filteredQuestions = questionBank.filter((q) =>
    q.questionText.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#142B50] text-white px-4 py-3 rounded-xl shadow-modal flex items-center gap-2.5 text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <Breadcrumb
        items={[
          { label: 'Evaluasi', href: '/exams' },
          { label: 'Bank Soal Sekolah' },
        ]}
      />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">
            Bank Soal & Asesmen Terpusat
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Gudang butir soal objektif dan gambar pendukung yang dapat digunakan kembali untuk ujian CBT.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={handleOpenAdd}
          leftIcon={<PlusCircle className="w-4 h-4" />}
        >
          Tambah Soal Baru
        </Button>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-sm flex items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari teks soal atau kata kunci materi..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#142B50] bg-slate-50 focus:bg-white"
          />
        </div>
        <span className="text-xs text-slate-500 hidden sm:inline shrink-0">
          Tersedia: <strong>{filteredQuestions.length} Butir Soal</strong>
        </span>
      </div>

      {/* Questions List */}
      <div className="space-y-4">
        {filteredQuestions.map((q, idx) => (
          <div
            key={q.id}
            className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#142B50]">Butir #{idx + 1}</span>
                <Badge variant="primary" size="sm">Pilihan Ganda</Badge>
                <Badge variant="default" size="sm">Bobot: {q.points} Poin</Badge>
                {(q.imageStorageKey || q.imageUrl) && (
                  <Badge variant="default" size="sm">
                    <span className="inline-flex items-center gap-1">
                      <ImageIcon className="w-3 h-3" /> Bergambar
                    </span>
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleOpenEdit(q)}
                  className="text-slate-500 hover:text-[#142B50] p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
                  title="Edit Soal"
                  aria-label={`Edit butir soal ${idx + 1}`}
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(q.id)}
                  className="text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 cursor-pointer"
                  title="Hapus Soal"
                  aria-label={`Hapus butir soal ${idx + 1}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">
              {q.questionText}
            </p>

            {(q.imageStorageKey || q.imageUrl) && (
              <QuestionImagePreview
                storageKey={q.imageStorageKey}
                imageUrl={q.imageUrl}
                alt={q.imageName || `Gambar soal ${idx + 1}`}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {q.options?.map((opt) => (
                <div
                  key={opt.key}
                  className={`p-2.5 rounded-lg border ${
                    opt.key === q.correctAnswer
                      ? 'bg-emerald-50 border-emerald-300 font-semibold text-emerald-900'
                      : 'bg-slate-50 border-slate-100 text-slate-600'
                  }`}
                >
                  <span className="font-bold mr-1.5">{opt.key}.</span>
                  <span>{opt.text}</span>
                  {opt.key === q.correctAnswer && (
                    <span className="ml-2 text-[10px] text-emerald-600 font-bold uppercase">(Kunci)</span>
                  )}
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
              <strong>Pembahasan:</strong> {q.explanation}
            </p>
          </div>
        ))}
      </div>

      {/* Modal Tambah / Edit Soal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingQuestion(null);
        }}
        title={editingQuestion ? 'Edit Butir Soal' : 'Tambah Butir Soal ke Bank Soal'}
        description="Lengkapi stimulus pertanyaan, gambar pendukung opsional, opsi jawaban, dan pembahasan."
        maxWidth="lg"
      >
        <form onSubmit={handleSaveQuestion} className="space-y-4">
          <div>
            <label htmlFor="qb-text" className="block text-xs font-semibold text-slate-700 mb-1">
              Teks Pertanyaan
            </label>
            <textarea
              id="qb-text"
              rows={3}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Tuliskan stimulus narasi atau butir pertanyaan..."
              required
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50] focus:outline-none"
            />
          </div>

          {/* Optional Image Upload */}
          <div className="space-y-2">
            <label htmlFor="qb-image-input" className="block text-xs font-semibold text-slate-700">
              Gambar Pendukung Soal (Opsional: .jpg, .jpeg, .png, .webp, maks. {MAX_UPLOAD_SIZE_MB}MB)
            </label>

            {imageStorageKey || imageUrl ? (
              <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 truncate">
                    {imageName || 'Gambar soal'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl(undefined);
                      setImageStorageKey(undefined);
                      setImageName(undefined);
                    }}
                    className="inline-flex items-center gap-1 text-red-600 hover:underline font-semibold text-[11px] cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                    Hapus Gambar
                  </button>
                </div>
                <QuestionImagePreview
                  storageKey={imageStorageKey}
                  imageUrl={imageUrl}
                  alt={imageName || 'Preview gambar soal'}
                  className="max-h-48"
                />
              </div>
            ) : (
              <div className="p-4 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50/70 text-center space-y-1.5">
                <Upload className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
                <div className="text-xs text-slate-600">
                  <label
                    htmlFor="qb-image-input"
                    className="font-bold text-[#142B50] hover:underline cursor-pointer"
                  >
                    Pilih gambar pendukung
                  </label>
                  <span className="text-slate-500"> (.jpg, .jpeg, .png, .webp)</span>
                </div>
                {isUploading && (
                  <p className="text-[11px] text-slate-500">Mengunggah gambar...</p>
                )}
              </div>
            )}

            <input
              id="qb-image-input"
              type="file"
              accept=".jpg,.jpeg,.png,.webp"
              onChange={handleImageUpload}
              className="sr-only"
            />

            {uploadError && (
              <p className="text-xs text-red-600 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{uploadError}</span>
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="qb-opt-a" className="block text-xs font-semibold text-slate-700 mb-1">
                Opsi Pilihan A
              </label>
              <input
                id="qb-opt-a"
                type="text"
                value={optA}
                onChange={(e) => setOptA(e.target.value)}
                required
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
            <div>
              <label htmlFor="qb-opt-b" className="block text-xs font-semibold text-slate-700 mb-1">
                Opsi Pilihan B
              </label>
              <input
                id="qb-opt-b"
                type="text"
                value={optB}
                onChange={(e) => setOptB(e.target.value)}
                required
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
            <div>
              <label htmlFor="qb-opt-c" className="block text-xs font-semibold text-slate-700 mb-1">
                Opsi Pilihan C
              </label>
              <input
                id="qb-opt-c"
                type="text"
                value={optC}
                onChange={(e) => setOptC(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
            <div>
              <label htmlFor="qb-opt-d" className="block text-xs font-semibold text-slate-700 mb-1">
                Opsi Pilihan D
              </label>
              <input
                id="qb-opt-d"
                type="text"
                value={optD}
                onChange={(e) => setOptD(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="qb-key" className="block text-xs font-semibold text-slate-700 mb-1">
                Kunci Jawaban yang Benar
              </label>
              <select
                id="qb-key"
                value={correctKey}
                onChange={(e) => setCorrectKey(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50] bg-white font-bold"
              >
                <option value="A">Opsi A</option>
                <option value="B">Opsi B</option>
                <option value="C">Opsi C</option>
                <option value="D">Opsi D</option>
              </select>
            </div>
            <div>
              <label htmlFor="qb-points" className="block text-xs font-semibold text-slate-700 mb-1">
                Bobot Poin
              </label>
              <input
                id="qb-points"
                type="number"
                min={1}
                max={100}
                value={points}
                onChange={(e) => setPoints(Number(e.target.value))}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="qb-explanation" className="block text-xs font-semibold text-slate-700 mb-1">
              Pembahasan & Rujukan Solusi
            </label>
            <textarea
              id="qb-explanation"
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Jelaskan alasan kunci jawaban untuk review siswa..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#142B50]"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setIsModalOpen(false);
                setEditingQuestion(null);
              }}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isUploading}>
              {editingQuestion ? 'Simpan Perubahan' : 'Simpan Soal ke Bank'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
