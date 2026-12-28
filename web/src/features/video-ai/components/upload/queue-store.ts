"use client";
import type { RunFacts } from "../send-run";

// Runs that could not be sent are kept on the phone, with their video, until there is signal.
const NAME = "horsegpt-video";
const CHANGED = "horsegpt:video-queue";

export type Waiting = { ref: string; userId: string; facts: RunFacts; file: File; added: number; keepHours: number; problem?: string };

async function inStore<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open(NAME, 1);
    open.onupgradeneeded = () => { open.result.createObjectStore(NAME, { keyPath: "ref" }); };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(NAME, mode);
      const req = work(tx.objectStore(NAME));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const changed = () => window.dispatchEvent(new Event(CHANGED));

/** Keeps a run on the phone. The same ref replaces what was there, so a run is never kept twice. */
export async function putWaiting(entry: Waiting): Promise<void> {
  await inStore("readwrite", (s) => s.put(entry));
  changed();
}
export async function removeWaiting(ref: string): Promise<void> {
  await inStore("readwrite", (s) => s.delete(ref));
  changed();
}
/** Only the signed-in member's runs, oldest first. */
export async function listWaiting(userId: string): Promise<Waiting[]> {
  const all = await inStore<Waiting[]>("readonly", (s) => s.getAll() as IDBRequest<Waiting[]>);
  return all.filter((w) => w.userId === userId).sort((a, b) => a.added - b.added);
}
export function onQueueChange(run: () => void): () => void {
  window.addEventListener(CHANGED, run);
  return () => window.removeEventListener(CHANGED, run);
}
