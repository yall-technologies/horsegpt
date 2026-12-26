"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { refuse, without, type Waiting } from "../domain/waiting";
import { everyone, read, refresh, store } from "./kept";
import type { Told } from "./send-or-keep";

export type Send = (w: Waiting) => Promise<Told>;
const AGAIN_MS = 30_000;

/** Sends what the phone kept, oldest first, as soon as there is signal. `sent` is how many went through this time. */
export function useSender(send: Send) {
  const router = useRouter();
  const busy = useRef(false);
  const [sent, setSent] = useState(0);
  const flush = useCallback(async () => {
    if (busy.current || !navigator.onLine) return;
    busy.current = true;
    let n = 0;
    try {
      for (const w of read().mine.filter((x) => !x.no)) {
        const r = await send(w);
        store(r.ok ? without(everyone(), w.ref) : refuse(everyone(), w.ref, r.message));
        if (r.ok) n += 1;
      }
    } catch { /* The signal went again. What is left stays on the phone. */ }
    busy.current = false;
    if (n) { setSent(n); router.refresh(); }
  }, [send, router]);
  useEffect(() => {
    const go = () => { refresh(); void flush(); };
    const first = setTimeout(go);
    const timer = setInterval(go, AGAIN_MS);
    window.addEventListener("online", go);
    document.addEventListener("visibilitychange", go);
    return () => { clearTimeout(first); clearInterval(timer); window.removeEventListener("online", go); document.removeEventListener("visibilitychange", go); };
  }, [flush]);
  return { flush, sent };
}
