"use client";
import { useEffect } from "react";

type Lock = { release: () => Promise<void> };

/** Keeps the screen on while riding, where the phone allows it. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return;
    let lock: Lock | null = null, over = false;
    const ask = async () => {
      const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<Lock> } }).wakeLock;
      if (!wl || document.visibilityState !== "visible") return;
      try { lock = await wl.request("screen"); if (over) void lock.release().catch(() => {}); } catch { /* low battery or not allowed: the screen just turns off as usual */ }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => { over = true; document.removeEventListener("visibilitychange", ask); void lock?.release().catch(() => {}); };
  }, [on]);
}
