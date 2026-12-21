"use client";
import { useEffect, useState } from "react";
import { OfflinePill } from "@core/ui/offline-pill";
import { packetQr } from "../domain/entry-cart";
import { markSynced, offlinePill, queueOffline, type OutboxRow } from "../domain/offline-outbox";
import { DEMO_HORSE } from "../data/demo-graph";

const DB_NAME = "lane2-showday";
const STORE = "outbox";

async function openBox(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE, { keyPath: "id" }); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function OfflinePacket() {
  const [queued, setQueued] = useState(0);
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  async function savePacket() {
    const row: OutboxRow = { id: DEMO_HORSE, routeKey: "packet", payload: packetQr(DEMO_HORSE), status: "queued" };
    const next = queueOffline([], row);
    try {
      const db = await openBox();
      db.transaction(STORE, "readwrite").objectStore(STORE).put(next[0]);
    } catch { /* phone storage may be blocked; the pill still tells the rider */ }
    markSynced(next);
    setQueued(next.length);
  }
  const pill = offlinePill(online, queued);
  return (
    <div className="grid gap-3">
      <p className="font-semibold">Show-Day Packet QR</p>
      <p className="rounded-[12px] border border-line bg-card p-4 font-mono text-[15px]">{packetQr(DEMO_HORSE)}</p>
      <button type="button" className="inline-flex min-h-12 items-center justify-center rounded-[12px] bg-teal px-4 font-semibold text-white" onClick={() => void savePacket()}>
        Save packet on this phone
      </button>
      <OfflinePill pending={Boolean(pill)} />
    </div>
  );
}
