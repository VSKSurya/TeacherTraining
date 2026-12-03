const DATABASE_NAME = 'teacher-training-content-library-files';
const STORE_NAME = 'files';
const DATABASE_VERSION = 1;
export const CONTENT_LIBRARY_UPLOADS_KEY = 'teacher-training-content-library-uploads';

export type UploadedContent = {
  id: string;
  title: string;
  fileName: string;
  category: 'Presentation' | 'Video' | 'Documents';
  format: string;
  sourceType?: 'YouTube' | 'Video';
  youtubeId?: string;
  sizeBytes: number;
  language: string;
  tags: string[];
  trainingPlanCode?: string;
  trainingPlanName?: string;
  uploadedBy: string;
  uploadedAt: string;
};

export function readUploadedContent(): UploadedContent[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CONTENT_LIBRARY_UPLOADS_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter(item => item && typeof item.id === 'string') as UploadedContent[] : [];
  } catch { return []; }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open Content Library file storage.'));
  });
}

export async function saveContentFile(id: string, file: Blob): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      transaction.objectStore(STORE_NAME).put(file, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not save the Content Library file.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Content Library file storage was interrupted.'));
    });
  } finally { database.close(); }
}

export async function getContentFile(id: string): Promise<Blob | undefined> {
  const database = await openDatabase();
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const request = database.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(id);
      request.onsuccess = () => resolve(request.result as Blob | undefined);
      request.onerror = () => reject(request.error ?? new Error('Could not read the Content Library file.'));
    });
  } finally { database.close(); }
}
