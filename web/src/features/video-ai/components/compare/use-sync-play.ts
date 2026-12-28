"use client";
import { useEffect, useRef, useState, type RefObject } from "react";
import { drifted, sideAt, timeline, type Anchors } from "../../domain/compare";

const MS = 1000;
const CAN_PLAY = 3; // HTMLMediaElement.HAVE_FUTURE_DATA
type Video = RefObject<HTMLVideoElement | null>;

const sidesOf = (a: Video, b: Video, at: Anchors, durations: Anchors) => [
  { v: a.current, anchor: at.a, duration: durations.a }, { v: b.current, anchor: at.b, duration: durations.b },
];
const stopBoth = (a: Video, b: Video) => { a.current?.pause(); b.current?.pause(); };
/** Puts both videos at run time t. */
function place(a: Video, b: Video, t: number, at: Anchors, durations: Anchors) {
  for (const s of sidesOf(a, b, at, durations)) if (s.v) s.v.currentTime = sideAt(t, s.anchor, s.duration).ms / MS;
}

/** Plays two videos in step. t is the run time in ms, with 0 at the lined-up moment. */
export function useSyncPlay(a: Video, b: Video, anchors: Anchors, durations: Anchors, speed: number) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useRef(0);

  function seek(to: number, at: Anchors = anchors) {
    const range = timeline(at, durations.a, durations.b);
    now.current = Math.min(range.to, Math.max(range.from, to));
    setT(now.current);
    place(a, b, now.current, at, durations);
  }
  function pause() {
    setPlaying(false);
    stopBoth(a, b);
  }

  useEffect(() => {
    for (const v of [a.current, b.current]) if (v) v.playbackRate = speed;
  }, [a, b, speed]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const live = sidesOf(a, b, anchors, durations).flatMap((s) => (s.v && sideAt(now.current, s.anchor, s.duration).inside && !s.v.ended ? [{ ...s, v: s.v }] : []));
      if (!live.length) { // both videos are done
        now.current = timeline(anchors, durations.a, durations.b).to;
        setT(now.current);
        setPlaying(false);
        stopBoth(a, b);
        return;
      }
      const ready = (v: HTMLVideoElement) => !v.seeking && v.readyState >= CAN_PLAY;
      const waiting = live.some((s) => !ready(s.v));
      // Start whichever should be running; hold a ready one while the other catches up.
      for (const s of live) {
        if (waiting && ready(s.v)) s.v.pause();
        else if (s.v.paused) s.v.play().catch((e: unknown) => {
          if (e instanceof DOMException && e.name === "AbortError") return; // held again before it could start
          setPlaying(false);
          stopBoth(a, b);
          setError("The videos wouldn't start. Tap play again.");
        });
      }
      const lead = live[0];
      if (!waiting && lead) {
        now.current = Math.max(now.current, lead.v.currentTime * MS - lead.anchor);
        setT(now.current);
        for (const s of live.slice(1)) {
          const want = sideAt(now.current, s.anchor, s.duration).ms;
          if (drifted(s.v.currentTime * MS, want)) s.v.currentTime = want / MS;
        }
      }
      // A video that hasn't reached its first picture yet, or is past its last, stays still.
      for (const s of sidesOf(a, b, anchors, durations)) if (s.v && !live.some((l) => l.v === s.v) && !s.v.paused) s.v.pause();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, anchors, durations, a, b]);

  const play = () => {
    setError(null);
    const range = timeline(anchors, durations.a, durations.b);
    if (now.current >= range.to) seek(range.from);
    setPlaying(true);
  };

  return { t, playing, error, play, pause, seek };
}
