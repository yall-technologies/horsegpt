"use client";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { checkInAction } from "../actions/day-check-in";
import { addToQueue, dropSent, parseQueue } from "../domain/day-queue";

export type Kept = { id: string; code: string };
export type GateNote = { ok: boolean; message: string };
const RETRY_MS = 15000;

/** Check-ins are kept on this phone until the server answers, so the gate keeps moving with no signal. */
export function useCheckInQueue(eventId: string) {
  const router = useRouter();
  const key = `hg-checkin-${eventId}`;
  const [waiting, setWaiting] = useState(0);
  const [notes, setNotes] = useState<GateNote[]>([]);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const memory = useRef<Kept[]>([]); // when the phone won't store anything

  const read = useCallback((): Kept[] => {
    try { return parseQueue<Kept>(localStorage.getItem(key)); } catch { return memory.current; }
  }, [key]);
  const write = useCallback((q: Kept[]) => {
    memory.current = q;
    try { localStorage.setItem(key, JSON.stringify(q)); } catch { /* storage full or off */ }
    setWaiting(q.length);
  }, [key]);

  const flush = useCallback(async () => {
    setWaiting(read().length);
    if (sending.current || !navigator.onLine) return;
    sending.current = true;
    setBusy(true);
    const answers: GateNote[] = [];
    try {
      for (let next = read()[0]; next; next = read()[0]) {
        const f = new FormData();
        f.set("event", eventId);
        f.set("code", next.code);
        const r = await checkInAction(null, f);
        if (!r || r.retry) { if (r) answers.push(r); break; }
        answers.push(r);
        write(dropSent(read(), [next.id], (x) => x.id));
      }
    } catch { /* no signal: what is left stays on this phone */ }
    sending.current = false;
    setBusy(false);
    if (answers.length) { setNotes(answers); router.refresh(); }
  }, [eventId, read, write, router]);

  const add = (code: string) => {
    setNotes([]);
    write(addToQueue(read(), [{ id: `${Date.now()}-${code}`, code }], (x) => x.code.toUpperCase()));
    void flush();
  };

  const sendKept = useEffectEvent(() => { void flush(); });
  useEffect(() => {
    const first = setTimeout(() => sendKept());
    const again = setInterval(() => sendKept(), RETRY_MS);
    const on = () => sendKept();
    window.addEventListener("online", on);
    return () => { clearTimeout(first); clearInterval(again); window.removeEventListener("online", on); };
  }, []);

  return { add, waiting, notes, busy };
}
