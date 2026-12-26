"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@core/ui/button";
import { logCareAction } from "../actions/log-care";
import { logCheckAction } from "../actions/log-check";
import { logNoteAction } from "../actions/log-note";
import { logUseAction } from "../actions/log-use";
import { logWeightAction } from "../actions/log-weight";
import type { FormResult } from "../domain/form";
import { formOf, KEPT_EVENT, readKept, sendKept, writeKept, type Kept, type KeepKind } from "../domain/outbox";
import { keptWords } from "./outbox-words";

const ACTIONS: Record<KeepKind, (prev: FormResult, f: FormData) => Promise<FormResult>> = { use: logUseAction, care: logCareAction, weight: logWeightAction, note: logNoteAction, check: logCheckAction };
const CHANGED = "stock-kept-changed";
const changed = () => window.dispatchEvent(new Event(CHANGED));
const snapshot = () => { try { return JSON.stringify(readKept(localStorage)); } catch { return "[]"; } };
const subscribe = (fn: () => void) => {
  window.addEventListener(KEPT_EVENT, fn); window.addEventListener(CHANGED, fn); window.addEventListener("storage", fn);
  return () => { window.removeEventListener(KEPT_EVENT, fn); window.removeEventListener(CHANGED, fn); window.removeEventListener("storage", fn); };
};
const same = (a: Kept, b: Kept) => a.at === b.at && a.kind === b.kind;

/** Logs waiting on this phone. They go in by themselves when the signal is back. */
export function OutboxBar() {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribe, snapshot, () => "[]");
  const lines = useMemo(() => JSON.parse(raw) as Kept[], [raw]);
  const sending = useRef(false);
  const [busy, setBusy] = useState(false);
  const send = useCallback(async () => {
    if (sending.current || !JSON.parse(snapshot()).some((l: Kept) => !l.why)) return;
    sending.current = true;
    setBusy(true);
    try {
      const { sent } = await sendKept(localStorage, (line) => ACTIONS[line.kind](null, formOf(line.fields)));
      if (sent) router.refresh();
    } finally {
      sending.current = false;
      setBusy(false);
      changed();
    }
  }, [router]);
  useEffect(() => {
    const now = () => { void send(); };
    const kept = () => { if (navigator.onLine) now(); };
    window.addEventListener("online", now); window.addEventListener(KEPT_EVENT, kept);
    const first = setTimeout(kept, 0);
    return () => { clearTimeout(first); window.removeEventListener("online", now); window.removeEventListener(KEPT_EVENT, kept); };
  }, [send]);
  const change = (line: Kept, to: Kept | null) => {
    writeKept(localStorage, readKept(localStorage).flatMap((l) => (same(l, line) ? (to ? [to] : []) : [l])));
    changed();
  };
  if (!lines.length) return null;
  const waiting = lines.filter((l) => !l.why), refused = lines.filter((l) => l.why);
  return (
    <div className="mb-4 grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft px-3 py-2 text-ink">
      {waiting.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="min-w-0 flex-1 basis-48 font-semibold">{waiting.length === 1 ? "1 log is" : `${waiting.length} logs are`} waiting for a signal</p>
          <Button size="sm" disabled={busy} onClick={() => { void send(); }}>{busy ? "Sending…" : "Send now"}</Button>
        </div>
      )}
      {refused.map((l) => (
        <div key={`${l.kind}${l.at}`} className="grid gap-1 rounded-[12px] border border-error-line bg-error-soft px-3 py-2">
          <p className="font-semibold long-text">Not saved: {keptWords(l)}</p>
          <p className="long-text">{l.why}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy} onClick={() => { change(l, { ...l, why: undefined }); void send(); }}>Try again</Button>
            <Button size="sm" variant="ghost" onClick={() => change(l, null)}>Take it off this phone</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
