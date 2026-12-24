import { FileAttachment } from '../types';
import { formatFileSize } from './media';

const DB_NAME = 'lms_techsoe_storage_v1';
const STORE_NAME = 'uploaded_files';
const DB_VERSION = 1;

const objectUrlCache = new Map<string, string>();

function openFileDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB tidak tersedia di browser ini.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Gagal membuka penyimpanan lokal.'));
  });
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

/**
 * Menyimpan berkas yang diunggah ke IndexedDB berdasarkan folder
 * (materials, submissions, question-bank, leave-letters) agar aman dari batas 5MB localStorage.
 */
export async function saveUploadedFile(
  file: File,
  folder: 'materials' | 'assignments' | 'submissions' | 'question-bank' | 'leave-letters'
): Promise<FileAttachment> {
  const safeName = sanitizeFileName(file.name);
  const storageKey = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeName}`;

  try {
    const db = await openFileDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(file, storageKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Gagal menyimpan file.'));
    });
    db.close();

    const objectUrl = URL.createObjectURL(file);
    objectUrlCache.set(storageKey, objectUrl);

    return {
      name: file.name,
      size: formatFileSize(file.size),
      mimeType: file.type,
      storageKey,
      url: objectUrl,
    };
  } catch {
    // Fallback to temporary blob URL if IndexedDB is blocked
    const fallbackUrl = URL.createObjectURL(file);
    return {
      name: file.name,
      size: formatFileSize(file.size),
      mimeType: file.type,
      url: fallbackUrl,
    };
  }
}

export async function getUploadedFileBlob(storageKey?: string, fallbackUrl?: string): Promise<Blob | null> {
  if (storageKey) {
    try {
      const db = await openFileDB();
      const blob = await new Promise<Blob | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(storageKey);
        req.onsuccess = () => resolve(req.result as Blob | undefined);
        req.onerror = () => reject(req.error);
      });
      db.close();
      if (blob) return blob;
    } catch {
      // Fallback below
    }
  }

  if (fallbackUrl && fallbackUrl !== '#demo-download' && (fallbackUrl.startsWith('blob:') || fallbackUrl.startsWith('data:'))) {
    try {
      const res = await fetch(fallbackUrl);
      if (res.ok) return await res.blob();
    } catch {
      return null;
    }
  }

  return null;
}

export async function getUploadedFileUrl(storageKey?: string, fallbackUrl?: string): Promise<string> {
  if (!storageKey) return fallbackUrl || '';
  if (objectUrlCache.has(storageKey)) {
    return objectUrlCache.get(storageKey) as string;
  }

  try {
    const db = await openFileDB();
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(storageKey);
      req.onsuccess = () => resolve(req.result as Blob | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (blob) {
      const url = URL.createObjectURL(blob);
      objectUrlCache.set(storageKey, url);
      return url;
    }
  } catch {
    // Ignore storage read failure and return fallback
  }

  return fallbackUrl || '';
}

export async function deleteUploadedFile(storageKey?: string): Promise<void> {
  if (!storageKey) return;
  const cached = objectUrlCache.get(storageKey);
  if (cached) {
    URL.revokeObjectURL(cached);
    objectUrlCache.delete(storageKey);
  }
  try {
    const db = await openFileDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(storageKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}

export async function clearAllUploadedFiles(): Promise<void> {
  objectUrlCache.forEach((url) => URL.revokeObjectURL(url));
  objectUrlCache.clear();
  try {
    const db = await openFileDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}

export async function triggerAttachmentDownload(attachment?: FileAttachment): Promise<boolean> {
  if (!attachment) return false;
  const url = await getUploadedFileUrl(attachment.storageKey, attachment.url);
  if (!url || url === '#demo-download') return false;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = attachment.name || 'lampiran';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
}
