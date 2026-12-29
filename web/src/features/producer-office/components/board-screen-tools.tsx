"use client";
import { useEffect, useState } from "react";
import { Button } from "@core/ui/button";

/** Fills the whole screen on a tap, and keeps the screen from going dark while the board shows. */
export function BoardScreenTools() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let left = false;
    const hold = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (left) void lock.release();
      } catch { /* low battery: the screen may go dark */ }
    };
    const onFull = () => setFull(Boolean(document.fullscreenElement));
    void hold();
    document.addEventListener("visibilitychange", hold);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      left = true;
      void lock?.release();
      document.removeEventListener("visibilitychange", hold);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, []);
  if (full) return null;
  return <Button variant="secondary" size="sm" onClick={() => void document.documentElement.requestFullscreen?.().catch(() => undefined)}>Fill the screen</Button>;
}
