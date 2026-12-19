"use client";
import { makeDeviceKeys, type PublicJwk } from "../domain/sealed-crypto";
import { sealedAction } from "../actions/sealed-action";

// This device's sealed-chat key, one per member on this browser, kept in IndexedDB. The private key is made
// non-exportable, so even this page's own code can't read it out; only its public part is sent to HorseGPT.
export type DeviceKey = { id: string; privateKey: CryptoKey; publicJwk: PublicJwk };
const DB = "horsegpt-sealed";
const STORE = "keys";

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}
async function io<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const d = await db();
  return new Promise((ok, fail) => {
    const r = run(d.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => ok(r.result as T);
    r.onerror = () => fail(r.error);
  });
}

export const loadDeviceKey = (me: string) => io<DeviceKey | undefined>("readonly", (s) => s.get(me));

export const deviceLabel = () => (typeof navigator === "undefined" ? "Device" : /iPhone|Android|iPad/.exec(navigator.userAgent)?.[0] ?? "Computer");

// Makes and publishes this device's key the first time; returns it after that, or a new one when the member removed
// this device in Settings (its id is no longer among `active`). null when the browser can't.
export async function ensureDeviceKey(me: string, active?: string[]): Promise<DeviceKey | null> {
  if (typeof indexedDB === "undefined" || !globalThis.crypto?.subtle) return null;
  const had = await loadDeviceKey(me);
  if (had && (!active || active.includes(had.id))) return had;
  const k = await makeDeviceKeys();
  const r = await sealedAction({ tool: "key_add", jwk: k.publicJwk, label: deviceLabel() });
  if (!r.id) return null;
  const key: DeviceKey = { id: r.id, privateKey: k.privateKey, publicJwk: k.publicJwk };
  await io("readwrite", (s) => s.put(key, me));
  return key;
}
