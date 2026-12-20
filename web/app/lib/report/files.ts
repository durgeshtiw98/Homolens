/** Original report files remain in this browser's IndexedDB. */
const DB = 'hemolens.report-files.v1';
const STORE = 'files';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Browser storage is unavailable.'));
    request.onblocked = () => reject(new Error('Browser storage is blocked by another tab.'));
  });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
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

export async function saveReportFile(id: string, file: Blob) { await transact('readwrite', store => store.put(file, id)); }
export async function loadReportFile(id: string): Promise<Blob | null> { const file = await transact<unknown>('readonly', store => store.get(id)); return file instanceof Blob ? file : null; }
export async function deleteReportFile(id: string) { await transact('readwrite', store => store.delete(id)); }
export async function clearReportFiles() { await transact('readwrite', store => store.clear()); }
