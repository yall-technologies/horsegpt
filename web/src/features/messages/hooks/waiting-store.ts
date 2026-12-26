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
const snapshot = () => JSON.stringify(readWaiting(localStorage));

export const waiting = {
  list: () => readWaiting(localStorage),
  add: (w: Waiting) => { addWaiting(localStorage, w); tell(); },
  drop: (client: string) => { dropWaiting(localStorage, client); tell(); },
  fail: (client: string, error?: string) => { failWaiting(localStorage, client, error); tell(); },
};

/** Messages still on this phone, kept in step between tabs. */
export function useWaiting(chat?: string): Waiting[] {
  const raw = useSyncExternalStore(watch, snapshot, () => "[]");
  return useMemo(() => (JSON.parse(raw) as Waiting[]).filter((w) => !chat || w.chat === chat), [raw, chat]);
}
