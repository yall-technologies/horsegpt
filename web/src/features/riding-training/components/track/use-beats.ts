"use client";
import { useCallback, useRef } from "react";
import type { Tracked } from "../../domain/tracker-state";
import { useHeartStrap } from "../devices/use-heart-strap";

const BEAT_EVERY_MS = 5000;

/** The strap's readings, kept on the ride every few seconds. */
export function useBeats(change: (step: (r: Tracked) => Tracked | null, later?: boolean) => void) {
  const last = useRef(0);
  const onReading = useCallback((bpm: number) => {
    const t = Date.now();
    if (t - last.current < BEAT_EVERY_MS) return;
    last.current = t;
    change((r) => (r.status === "tracking" ? { ...r, beats: [...r.beats, [t, bpm]] } : null), true);
  }, [change]);
  return useHeartStrap({ onReading });
}
