// Things typed without signal, kept on the phone until the server has them. One small box per kind of thing.
type Job = { id: string };

export type OfflineBox<T extends Job> = { put: (job: T) => Promise<void>; remove: (id: string) => Promise<void>; list: () => Promise<T[]> };

function open(name: string, store: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(store)) req.result.createObjectStore(store, { keyPath: "id" }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<R>(name: string, store: string, mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  const db = await open(name, store);
  try {
    return await new Promise<R>((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const req = act(tx.objectStore(store));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export function offlineBox<T extends Job>(name: string, store = "jobs"): OfflineBox<T> {
  return {
    put: async (job) => { await run(name, store, "readwrite", (s) => s.put(job)); },
    remove: async (id) => { await run(name, store, "readwrite", (s) => s.delete(id)); },
    list: () => run(name, store, "readonly", (s) => s.getAll() as IDBRequest<T[]>),
  };
}
