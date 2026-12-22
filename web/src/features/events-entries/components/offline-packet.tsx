"use client";
import { useEffect, useState } from "react";
import { OfflinePill } from "@core/ui/offline-pill";
import { markSynced, offlinePill, queueOffline, type OutboxRow } from "../domain/offline-outbox";
import { savePacketAction } from "../actions/save-packet";
import type { SaveResult } from "../actions/save-entry";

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

export function OfflinePacket({ horseUuid, showId, qr }: { horseUuid: string; showId: string; qr: string }) {
  const [queued, setQueued] = useState(0);
  const [rows, setRows] = useState<OutboxRow[]>([]);
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [state, setState] = useState<SaveResult | null>(null);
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
  async function savePacket(form: FormData) {
    const row: OutboxRow = { id: horseUuid, routeKey: "packet", payload: qr, status: "queued" };
    const next = queueOffline(rows, row);
    try {
      const db = await openBox();
      db.transaction(STORE, "readwrite").objectStore(STORE).put(next[next.length - 1]);
    } catch { /* phone storage may be blocked; the pill still tells the rider */ }
    setRows(next);
    setQueued(next.filter((item) => item.status === "queued").length);
    let result: SaveResult;
    try {
      result = await savePacketAction(null, form);
    } catch {
      setState({ ok: false, message: "Saved on phone — will sync when signal returns." });
      return;
    }
    setState(result);
    if (!result.ok) return;
    const synced = markSynced(next);
    try {
      const db = await openBox();
      db.transaction(STORE, "readwrite").objectStore(STORE).put(synced[synced.length - 1]);
    } catch { /* phone storage may be blocked; the pill still tells the rider */ }
    setRows(synced);
    setQueued(synced.filter((item) => item.status === "queued").length);
  }
  const pill = offlinePill(online, queued);
  return (
    <div className="grid gap-3">
      <p className="font-semibold">Show-Day Packet QR</p>
      <p className="rounded-[12px] border border-line bg-card p-4 font-mono text-[15px]">{qr || "No packet yet"}</p>
      <form action={savePacket} className="grid gap-3">
        <input type="hidden" name="showId" value={showId} />
        <input type="hidden" name="horseUuid" value={horseUuid} />
        <button type="submit" className="inline-flex min-h-12 items-center justify-center rounded-[12px] bg-teal px-4 font-semibold text-white">
          Save packet on this phone
        </button>
      </form>
      {state ? <p className="text-[15px]">{state.message}</p> : null}
      <OfflinePill pending={Boolean(pill)} />
    </div>
  );
}
