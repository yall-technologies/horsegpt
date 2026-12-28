"use client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { CHANGED, flush, refusedNow, type Refused } from "./outbox";
import { parseQueue, queueKey } from "./queue";

const watch = (changed: () => void) => {
  window.addEventListener(CHANGED, changed);
  window.addEventListener("storage", changed);
  return () => { window.removeEventListener(CHANGED, changed); window.removeEventListener("storage", changed); };
};
const raw = (member: string) => { try { return window.localStorage.getItem(queueKey(member)) ?? ""; } catch { return ""; } };
const NONE: readonly Refused[] = [];

export function useQueue(member: string) {
  const kept = useSyncExternalStore(watch, () => raw(member), () => "");
  const refused = useSyncExternalStore(watch, refusedNow, () => NONE);
  return { items: useMemo(() => parseQueue(kept), [kept]), refused };
}

/** Sends what is waiting when the screen opens and whenever the signal comes back. */
export function useSendWaiting(member: string) {
  useEffect(() => {
    const go = () => void flush(member);
    go();
    window.addEventListener("online", go);
    return () => window.removeEventListener("online", go);
  }, [member]);
}
