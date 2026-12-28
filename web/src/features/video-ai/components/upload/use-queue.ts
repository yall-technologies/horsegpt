"use client";
import { useCallback, useEffect, useState } from "react";
import { isNoSignal, waitedTooLong } from "../../domain/upload-plan";
import { sendRun } from "../send-run";
import { listWaiting, onQueueChange, putWaiting, removeWaiting, type Waiting } from "./queue-store";

// Shared by every list on the page, so one run is never sent twice at once.
const busy = new Set<string>();

/** The member's runs that are waiting to send, and the ways to send or drop them. */
export function useQueue(userId: string) {
  const [items, setItems] = useState<(Waiting & { old: boolean })[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState<{ ref: string; part: number } | null>(null);
  const [note, setNote] = useState("");
  const [sentIds, setSentIds] = useState<string[]>([]);

  const reload = useCallback(() => listWaiting(userId).then(
    (rows) => {
      const now = Date.now();
      const marked = rows.map((w) => ({ ...w, old: waitedTooLong(w.added, w.keepHours, now) }));
      setItems(marked); setFailed(false); return marked;
    },
    () => { setFailed(true); return []; },
  ), [userId]);

  const send = useCallback(async (item: Waiting) => {
    if (busy.has(item.ref)) return;
    busy.add(item.ref);
    setSending({ ref: item.ref, part: 0 });
    setNote("");
    try {
      const logId = await sendRun(item.file, item.facts, item.ref, (part) => setSending({ ref: item.ref, part }));
      await removeWaiting(item.ref);
      setSentIds((ids) => [...ids, logId]);
    } catch (e) {
      // A lost signal is tried again by itself. Anything else waits for the member.
      const offline = isNoSignal(e, navigator.onLine);
      if (offline) setNote("Still no signal. The run stays on this phone.");
      await putWaiting({ ...item, problem: offline ? undefined : (e as Error).message }).catch(() => setFailed(true));
    } finally {
      busy.delete(item.ref);
      setSending(null);
    }
  }, []);

  const sendAll = useCallback(async () => {
    const rows = await reload();
    for (const item of rows) {
      if (!navigator.onLine) return;
      if (!item.problem && !item.old) await send(item);
    }
  }, [reload, send]);

  useEffect(() => {
    const first = setTimeout(() => void sendAll(), 0);
    const again = () => void sendAll();
    window.addEventListener("online", again);
    const stop = onQueueChange(() => void reload());
    return () => { clearTimeout(first); window.removeEventListener("online", again); stop(); };
  }, [sendAll, reload]);

  const remove = useCallback((ref: string) => removeWaiting(ref).catch(() => setFailed(true)), []);
  return { items, failed, sending, note, sentIds, reload, send, remove };
}
