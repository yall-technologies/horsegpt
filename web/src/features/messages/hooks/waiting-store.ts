"use client";
import { useMemo, useSyncExternalStore } from "react";
import { addWaiting, dropWaiting, failWaiting, readWaiting, type Waiting } from "../domain/outbox";

const CHANGED = "hg-messages-waiting";
const tell = () => window.dispatchEvent(new Event(CHANGED));
const watch = (run: () => void) => {
  window.addEventListener(CHANGED, run);
  window.addEventListener("storage", run);
  return () => { window.removeEventListener(CHANGED, run); window.removeEventListener("storage", run); };
};

export const waiting = {
  list: (me: string) => readWaiting(localStorage, me),
  add: (w: Waiting) => { addWaiting(localStorage, w); tell(); },
  drop: (w: Waiting) => { dropWaiting(localStorage, w); tell(); },
  fail: (w: Waiting, error?: string) => { failWaiting(localStorage, w, error); tell(); },
};

/** This member's messages still on this phone, kept in step between tabs. */
export function useWaiting(me: string, chat?: string): Waiting[] {
  const raw = useSyncExternalStore(watch, () => JSON.stringify(waiting.list(me)), () => "[]");
  return useMemo(() => (JSON.parse(raw) as Waiting[]).filter((w) => !chat || w.chat === chat), [raw, chat]);
}
