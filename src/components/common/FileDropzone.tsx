import React, { useRef, useState } from 'react';
import { Upload, FileText } from 'lucide-react';
import { cn } from '../../utils/cn';

interface FileDropzoneProps {
  id: string;
  accept: string;
  onFileSelect?: (file: File) => void;
  onFilesSelect?: (files: File[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  isUploading?: boolean;
  uploadingText?: string;
  actionLabel?: string;
  hint?: string;
  icon?: 'upload' | 'document';
  compact?: boolean;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  id,
  accept,
  onFileSelect,
  onFilesSelect,
  multiple = false,
  disabled = false,
  isUploading = false,
  uploadingText = 'Menyimpan berkas...',
  actionLabel = 'Pilih file dari perangkat',
  hint,
  icon = 'upload',
  compact = false,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || isUploading) return;
    dragCounter.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled || isUploading) return;
    e.dataTransfer.dropEffect = 'copy';
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = Math.max(0, dragCounter.current - 1);
    if (dragCounter.current === 0) {
      setIsDragging(false);
    }
  };

  const emitFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    if (multiple && onFilesSelect) {
      onFilesSelect(files);
    } else if (onFilesSelect) {
      onFilesSelect([files[0]]);
    } else if (onFileSelect) {
      onFileSelect(files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current = 0;
    setIsDragging(false);
    if (disabled || isUploading) return;

    emitFiles(e.dataTransfer.files);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    emitFiles(e.target.files);
    e.target.value = '';
  };

  const handleOpenPicker = () => {
    if (disabled || isUploading) return;
    inputRef.current?.click();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleOpenPicker();
    }
  };

  const IconComponent = icon === 'document' ? FileText : Upload;

  return (
    <div
      role="button"
      tabIndex={disabled || isUploading ? -1 : 0}
      aria-label={`${actionLabel}. Seret dan lepas file ke area ini atau tekan Enter untuk memilih file.`}
      aria-disabled={disabled || isUploading}
      onClick={handleOpenPicker}
      onKeyDown={handleKeyDown}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        'border-2 border-dashed rounded-xl text-center transition-all select-none focus:outline-none focus:ring-2 focus:ring-[#142B50] focus:ring-offset-1',
        compact ? 'p-3.5 space-y-1' : 'p-5 space-y-1.5',
        isDragging
          ? 'border-[#142B50] bg-[#EAF0F8] scale-[1.01]'
          : 'border-slate-300 bg-slate-50/70 hover:border-[#142B50]/60 hover:bg-slate-50',
        disabled || isUploading ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
      )}
    >
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleInputChange}
        disabled={disabled || isUploading}
        className="sr-only"
      />

      <IconComponent
        className={cn(
          'mx-auto transition-colors pointer-events-none',
          compact ? 'w-5 h-5' : 'w-7 h-7',
          isDragging ? 'text-[#142B50]' : 'text-slate-400'
        )}
        aria-hidden="true"
      />

      <div className="text-xs text-slate-600 pointer-events-none">
        {isDragging ? (
          <p className="font-bold text-[#142B50]">Lepaskan file di sini untuk mengunggah</p>
        ) : (
          <>
            <span className="font-bold text-[#142B50] underline underline-offset-2">
              {actionLabel}
            </span>
            <span className="text-slate-500"> atau seret & lepas file ke sini</span>
            {hint && <p className="text-[11px] text-slate-500 mt-0.5">{hint}</p>}
          </>
        )}
      </div>

      {isUploading && (
        <p className="text-[11px] font-medium text-[#142B50] pointer-events-none">
          {uploadingText}
        </p>
      )}
    </div>
  );
};
