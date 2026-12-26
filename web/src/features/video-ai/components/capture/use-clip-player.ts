"use client";
import { useCallback, useRef, useState } from "react";

const FAR_S = 1e7;

/** Plays a file held in memory. A recording made in the browser often has no length until the player is sent to its end. */
export function useClipPlayer(file: File, startAt = 0) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const attach = useCallback((v: HTMLVideoElement | null) => {
    video.current = v;
    if (!v) return;
    const url = URL.createObjectURL(file);
    v.src = url;
    return () => { URL.revokeObjectURL(url); video.current = null; };
  }, [file]);
  const measure = () => {
    const v = video.current;
    if (!v) return;
    if (Number.isFinite(v.duration)) {
      if (seconds === null) v.currentTime = Math.min(startAt, v.duration);
      setSeconds(v.duration);
    } else v.currentTime = FAR_S;
  };
  const seek = (s: number) => { const v = video.current; if (v) { v.pause(); v.currentTime = s; } };
  return { attach, seconds, seek, events: { onLoadedMetadata: measure, onDurationChange: measure } };
}
