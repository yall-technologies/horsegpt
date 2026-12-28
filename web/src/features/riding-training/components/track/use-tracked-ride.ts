"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Tracked } from "../../domain/tracker-state";
import { keepRide, loadRide } from "./store";

const STORE_EVERY_MS = 5000;

/** The ride on this phone: kept as it goes, and picked up again after a reload, a locked phone or a closed app. */
export function useTrackedRide() {
  const [ride, setRide] = useState<Tracked | null>(null);
  const [resumed, setResumed] = useState(false);
  const [ready, setReady] = useState(false);
  const [full, setFull] = useState(false);
  const now = useRef<Tracked | null>(null);
  const kept = useRef(0);

  /** later: a new GPS point, worth writing down only every few seconds. */
  const change = useCallback((step: (r: Tracked) => Tracked | null, later = false) => {
    const next = now.current && step(now.current);
    if (!next) return;
    now.current = next;
    setRide(next);
    if (later && Date.now() - kept.current < STORE_EVERY_MS) return;
    setFull(!keepRide(next));
    kept.current = Date.now();
  }, []);
  const replace = useCallback((next: Tracked | null) => {
    now.current = next;
    setRide(next);
    setFull(!keepRide(next));
    setResumed(false);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const saved = loadRide();
      if (saved) { now.current = saved; setRide(saved); setResumed(true); }
      setReady(true);
    }, 0);
    const hide = () => { if (document.visibilityState !== "visible" && now.current) keepRide(now.current); };
    document.addEventListener("visibilitychange", hide);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", hide); };
  }, []);

  return { ride, ready, resumed, full, change, replace, current: now };
}
