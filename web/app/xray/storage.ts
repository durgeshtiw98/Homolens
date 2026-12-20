/** X-ray images and analyses stay in this browser's IndexedDB. */
export type XrayStored = {
  id: string;
  savedAt: string;
  fileName: string;
  file: Blob;
  result: { classification: 'Normal' | 'Pneumonia'; normal: number; pneumonia: number };
  visualization: Blob | null;
};

const DB_NAME = 'hemolens.xray.v1';
const STORE = 'analyses';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Browser storage is unavailable.'));
    request.onblocked = () => reject(new Error('Browser storage is blocked by another tab.'));
  });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error ?? request.error ?? new Error('Browser storage could not be updated.'));
      tx.onerror = () => reject(tx.error ?? request.error ?? new Error('Browser storage could not be updated.'));
    });
  } finally { db.close(); }
}

export async function listXrays(): Promise<XrayStored[]> {
  const rows = await transact<XrayStored[]>('readonly', store => store.getAll());
  return rows.filter(row => row && typeof row.id === 'string' && typeof row.savedAt === 'string' && typeof row.fileName === 'string' && row.file instanceof Blob && row.result && (row.result.classification === 'Normal' || row.result.classification === 'Pneumonia') && Number.isFinite(row.result.normal) && Number.isFinite(row.result.pneumonia)).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function saveXray(row: XrayStored): Promise<void> {
  await transact('readwrite', store => store.put(row));
}

export async function deleteXray(id: string): Promise<void> {
  await transact('readwrite', store => store.delete(id));
}
