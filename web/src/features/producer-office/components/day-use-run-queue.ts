"use client";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { saveRunsAction } from "../actions/day-save-runs";
import { addToQueue, dropSent, parseQueue } from "../domain/day-queue";
import { runKey, type Local, type RunInput } from "../domain/day-run";

const marks = (q: RunInput[], state: Local["state"]) =>
  Object.fromEntries(q.map((r) => [runKey(r), { time: r.time, code: r.code, score: r.score, state }]));
const count = (n: number) => `${n} run${n > 1 ? "s" : ""}`;

// Runs are kept on this phone (localStorage) until the server confirms them, each with its own id,
// so a dropped signal never loses or doubles a run.
export function useRunQueue(eventId: string, classId: string) {
  const router = useRouter();
  const key = `hg-scorer-${classId}`;
  const [local, setLocal] = useState<Record<string, Local>>({});
  const [announce, setAnnounce] = useState("");

  const read = useCallback((): RunInput[] => {
    try { return parseQueue<RunInput>(localStorage.getItem(key)); } catch { return []; }
  }, [key]);
  const write = useCallback((q: RunInput[]) => { try { localStorage.setItem(key, JSON.stringify(q)); } catch { /* storage full or off */ } }, [key]);

  const flush = useCallback(async (extra: RunInput[] = []) => {
    const q = addToQueue(read(), extra, runKey);
    write(q);
    if (!q.length) return;
    setLocal((s) => ({ ...s, ...marks(q, "sending") }));
    const keep = () => {
      setLocal((s) => ({ ...s, ...marks(q, "queued") }));
      setAnnounce(`No signal. ${count(q.length)} kept on this phone; they send when signal is back.`);
    };
    if (typeof navigator !== "undefined" && !navigator.onLine) { keep(); return; }
    try {
      const res = await saveRunsAction(eventId, q);
      write(dropSent(read(), res.map((x) => x.clientUuid), (r) => r.clientUuid));
      setLocal((s) => {
        const n = { ...s };
        for (const x of res) {
          const r = q.find((y) => y.clientUuid === x.clientUuid);
          if (r) n[runKey(r)] = { time: r.time, code: r.code, score: r.score, state: x.ok ? "saved" : "error", message: x.message };
        }
        return n;
      });
      const bad = res.filter((x) => !x.ok).length;
      setAnnounce(bad ? `${count(bad)} not saved. See the message on the run.` : `${count(res.length)} saved.`);
      router.refresh();
    } catch {
      keep();
    }
  }, [eventId, read, write, router]);

  // Sends runs kept on this phone: once on arrival, then each time signal comes back.
  const sendKept = useEffectEvent(() => { void flush(); });
  useEffect(() => {
    const first = setTimeout(() => sendKept()); // right after the page paints, so the screen shows first
    const on = () => sendKept();
    window.addEventListener("online", on);
    return () => { clearTimeout(first); window.removeEventListener("online", on); };
  }, []);

  return { local, setLocal, announce, setAnnounce, flush };
}
