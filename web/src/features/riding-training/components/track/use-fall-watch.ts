"use client";
import { useCallback, useEffect, useState } from "react";
import { MS_PER_SECOND } from "@core/config/units";
import { fallStep, newFallState } from "../../domain/ride-core";

/** Watches for a hard hit then lying still. left: seconds until the people watching are told, or null. */
export function useFallWatch(on: boolean, stillSeconds: number, answerSeconds: number, onNoAnswer: () => void) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!on) return;
    const seen = newFallState();
    const moved = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x == null || a.y == null || a.z == null) return;
      if (fallStep(seen, Math.hypot(a.x, a.y, a.z), e.timeStamp || performance.now(), stillSeconds * MS_PER_SECOND)) setLeft((v) => v ?? answerSeconds);
    };
    window.addEventListener("devicemotion", moved);
    return () => window.removeEventListener("devicemotion", moved);
  }, [on, stillSeconds, answerSeconds]);
  useEffect(() => {
    if (left === null) return;
    const t = setTimeout(() => { if (left > 0) setLeft(left - 1); else { setLeft(null); onNoAnswer(); } }, left > 0 ? MS_PER_SECOND : 0);
    return () => clearTimeout(t);
  }, [left, onNoAnswer]);
  const clear = useCallback(() => setLeft(null), []);
  return { left, clear };
}

/** iPhones ask before a page may feel movement; it has to be asked from a tap. */
export async function askForMotion() {
  const dm = (globalThis as unknown as { DeviceMotionEvent?: { requestPermission?: () => Promise<string> } }).DeviceMotionEvent;
  try { await dm?.requestPermission?.(); } catch { /* the fall alert won't run; the rest does */ }
}
