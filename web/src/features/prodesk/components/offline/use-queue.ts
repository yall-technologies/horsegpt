"use client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { CHANGED, flush } from "./outbox";
import { parseQueue, queueKey } from "./queue";

const watch = (changed: () => void) => {
  window.addEventListener(CHANGED, changed);
  window.addEventListener("storage", changed);
  return () => { window.removeEventListener(CHANGED, changed); window.removeEventListener("storage", changed); };
};
const raw = (member: string) => { try { return window.localStorage.getItem(queueKey(member)) ?? ""; } catch { return ""; } };

/** kept: all of it. items: what still waits to be sent. refused: what the server turned down. */
export function useQueue(member: string) {
  const text = useSyncExternalStore(watch, () => raw(member), () => "");
  return useMemo(() => { const kept = parseQueue(text); return { kept, items: kept.filter((i) => !i.refused), refused: kept.filter((i) => i.refused) }; }, [text]);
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
