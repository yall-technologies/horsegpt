"use client";
import { useCallback, useEffect, useState } from "react";
import { offlineBox } from "@core/offline/box";
import { OfflinePill } from "@core/ui/offline-pill";
import { markSynced, offlinePill, queueOffline, type OutboxRow } from "../domain/offline-outbox";
import { savePacketAction } from "../actions/save-packet";
import type { SaveResult } from "../actions/save-entry";

const box = offlineBox<OutboxRow>("lane2-showday", "outbox");
const WAITING: SaveResult = { ok: false, message: "Saved on phone. It sends by itself when signal returns." };

export function OfflinePacket({ horseUuid, showId, qr }: { horseUuid: string; showId: string; qr: string }) {
  const [rows, setRows] = useState<OutboxRow[]>([]);
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [state, setState] = useState<SaveResult | null>(null);

  const send = useCallback(async (row: OutboxRow) => {
    const form = new FormData();
    form.set("showId", row.showId ?? "");
    form.set("horseUuid", row.id);
    let result: SaveResult;
    try { result = await savePacketAction(null, form); } catch { setState(WAITING); return; }
    setState(result);
    if (!result.ok) return;
    await box.remove(row.id).catch(() => undefined);
    setRows((all) => all.map((r) => (r.id === row.id ? markSynced([r])[0] ?? r : r)));
  }, []);

  // Packets saved before a reload or a dead battery are still in the phone's box: show them and send them.
  useEffect(() => {
    const resend = async () => {
      const kept = (await box.list().catch(() => [])).filter((r) => r.status === "queued" && r.showId);
      setRows(kept);
      if (navigator.onLine) for (const row of kept) await send(row);
    };
    const first = window.setTimeout(() => void resend(), 0);
    const on = () => { setOnline(true); void resend(); };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [send]);

  async function savePacket() {
    const row: OutboxRow = { id: horseUuid, routeKey: "packet", payload: qr, status: "queued", showId };
    await box.put(row).catch(() => undefined); // phone storage may be blocked; the pill still tells the rider
    setRows((all) => queueOffline(all.filter((r) => r.id !== row.id), row));
    await send(row);
  }
  const queued = rows.filter((item) => item.status === "queued").length;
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
