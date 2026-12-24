import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, Image as ImageIcon, AlertCircle } from 'lucide-react';
import { FileAttachment } from '../../types';
import { Modal } from './Modal';
import { Button } from './Button';
import { PptSlideViewer } from './PptSlideViewer';
import { DocxDocumentViewer } from './DocxDocumentViewer';
import { ExcelSheetViewer } from './ExcelSheetViewer';
import { getFileCategory, isSafeExternalUrl } from '../../utils/media';
import { getUploadedFileUrl, triggerAttachmentDownload } from '../../utils/fileStorage';

interface FilePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  attachment: FileAttachment | null;
  title?: string;
}

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({
  isOpen,
  onClose,
  attachment,
  title,
}) => {
  const [resolvedUrl, setResolvedUrl] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!isOpen || !attachment) {
      setResolvedUrl('');
      return;
    }

    setLoading(true);
    getUploadedFileUrl(attachment.storageKey, attachment.url).then((url) => {
      if (active) {
        setResolvedUrl(url);
        setLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, [isOpen, attachment]);

  if (!attachment) return null;

  const category = getFileCategory(attachment.name, attachment.mimeType);
  const canRenderUrl = !!resolvedUrl && resolvedUrl !== '#demo-download' && isSafeExternalUrl(resolvedUrl);

  const handleDownload = async () => {
    await triggerAttachmentDownload(attachment);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title || `Pratinjau Berkas: ${attachment.name}`}
      description={`Ukuran: ${attachment.size}`}
      maxWidth="4xl"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Tutup
          </Button>
          {canRenderUrl && (
            <>
              {category !== 'ppt' && category !== 'doc' && category !== 'excel' && (
                <a
                  href={resolvedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Buka di Tab Baru</span>
                </a>
              )}
              <Button
                variant={category === 'ppt' || category === 'doc' || category === 'excel' ? 'outline' : 'primary'}
                size="sm"
                onClick={handleDownload}
                leftIcon={<Download className="w-3.5 h-3.5" />}
              >
                Unduh Berkas
              </Button>
            </>
          )}
        </>
      }
    >
      {category === 'ppt' ? (
        <PptSlideViewer attachment={attachment} />
      ) : category === 'doc' ? (
        <DocxDocumentViewer attachment={attachment} compact />
      ) : category === 'excel' ? (
        <ExcelSheetViewer attachment={attachment} compact />
      ) : loading ? (
        <div className="py-12 text-center text-xs text-slate-500">
          Memuat pratinjau berkas...
        </div>
      ) : !canRenderUrl ? (
        <div className="py-10 px-4 text-center space-y-3 bg-slate-50 rounded-xl border border-slate-200">
          <div className="w-12 h-12 rounded-xl bg-slate-200/80 text-[#142B50] mx-auto flex items-center justify-center">
            {category === 'image' ? (
              <ImageIcon className="w-6 h-6" aria-hidden="true" />
            ) : (
              <FileText className="w-6 h-6" aria-hidden="true" />
            )}
          </div>
          <p className="text-sm font-bold text-slate-900">{attachment.name}</p>
          <p className="text-xs text-slate-600 max-w-md mx-auto flex items-center justify-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
            <span>
              Ini adalah data contoh bawaan. Unggah file asli dari perangkat Anda untuk melihat pratinjau langsung dan mengunduhnya.
            </span>
          </p>
        </div>
      ) : category === 'image' ? (
        <div className="flex items-center justify-center bg-slate-100 rounded-xl p-3 border border-slate-200">
          <img
            src={resolvedUrl}
            alt={attachment.name}
            className="max-h-[65vh] w-auto max-w-full rounded-lg object-contain"
          />
        </div>
      ) : category === 'pdf' ? (
        <div className="w-full h-[65vh] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
          <iframe
            src={resolvedUrl}
            title={attachment.name}
            className="w-full h-full"
          />
        </div>
      ) : (
        <div className="py-10 px-4 text-center space-y-3 bg-slate-50 rounded-xl border border-slate-200">
          <div className="w-12 h-12 rounded-xl bg-[#EAF0F8] text-[#142B50] mx-auto flex items-center justify-center">
            <FileText className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-bold text-slate-900">{attachment.name}</p>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Format dokumen ini ({category.toUpperCase()}) tidak mendukung pratinjau langsung di browser. Silakan klik tombol <strong>Unduh Berkas</strong> untuk membukanya.
          </p>
        </div>
      )}
    </Modal>
  );
};
