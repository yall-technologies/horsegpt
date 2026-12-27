// The booth's store on this device (IndexedDB). The old "tickets" store from the first booth is left alone.
export const POS_DB = "horsegpt-countertop";
export const POS_STORE = "sales";
export const POS_DB_VERSION = 2;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(POS_DB, POS_DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(POS_STORE)) req.result.createObjectStore(POS_STORE, { keyPath: "offlineKey" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(POS_STORE, mode);
      const req = work(tx.objectStore(POS_STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const readStored = () => run<unknown[]>("readonly", (s) => s.getAll());
export const keepStored = <T extends { offlineKey: string }>(row: T) => run("readwrite", (s) => s.put(row));
export const dropStored = (key: string) => run("readwrite", (s) => s.delete(key));
