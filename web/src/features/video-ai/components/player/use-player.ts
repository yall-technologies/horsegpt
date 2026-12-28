"use client";
import { useEffect, useRef, useState } from "react";
import { onSeek } from "../seek";
import { WIDE } from "../../domain/units";

const USUAL_FPS = 30;

const MS = 1000;
const UNKNOWN_FRAME_MS = MS / USUAL_FPS;
/** Frame gaps outside this range are not a real frame rate (240 to 20 frames a second). */
const SHORTEST_FRAME_MS = 4, LONGEST_FRAME_MS = 50;
export type Loop = { a: number | null; b: number | null };
export const looping = (l: Loop): l is { a: number; b: number } => l.a !== null && l.b !== null && l.b > l.a;

/** Moves the video to a moment inside it and answers with that moment. */
function moveTo(v: HTMLVideoElement, ms: number): number {
  const to = Math.max(0, Number.isFinite(v.duration) ? Math.min(ms, v.duration * MS) : ms);
  v.currentTime = to / MS;
  return Math.round(to);
}

/** The video's time, shape, speed, steps and loop. */
export function usePlayer(videoUrl: string | null) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [atMs, setAtMs] = useState(0);
  const [lengthMs, setLengthMs] = useState(0);
  const [aspect, setAspect] = useState(WIDE);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeedState] = useState(1);
  const [loop, setLoop] = useState<Loop>({ a: null, b: null });
  const frameMs = useRef(UNKNOWN_FRAME_MS);

  const seek = (ms: number) => {
    const v = videoRef.current;
    if (v) setAtMs(moveTo(v, ms));
    else setAtMs(Math.round(Math.max(0, ms)));
  };
  const pause = () => videoRef.current?.pause();
  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => setPlaying(false));
    else v.pause();
  };
  const nudge = (ms: number) => { const v = videoRef.current; if (v) { v.pause(); seek(v.currentTime * MS + ms); } };
  const step = (frames: number) => nudge(frames * frameMs.current);
  const setSpeed = (s: number) => { if (videoRef.current) videoRef.current.playbackRate = s; setSpeedState(s); };

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const meta = () => {
      if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
      if (Number.isFinite(v.duration)) setLengthMs(Math.round(v.duration * MS));
    };
    const tick = () => setAtMs(Math.round(v.currentTime * MS));
    const state = () => { setPlaying(!v.paused); tick(); };
    const listen: [string, () => void][] = [["loadedmetadata", meta], ["durationchange", meta], ["timeupdate", tick], ["seeked", tick], ["play", state], ["pause", state]];
    for (const [name, run] of listen) v.addEventListener(name, run);
    meta();
    // Learns the real frame length from the frames as they play, where the browser can tell.
    let last: { time: number; count: number } | null = null, best = Infinity, handle = 0;
    const seen = (_: number, f: { mediaTime: number; presentedFrames: number }) => {
      const gap = last && f.presentedFrames === last.count + 1 ? (f.mediaTime - last.time) * MS : 0;
      if (gap >= SHORTEST_FRAME_MS && gap <= LONGEST_FRAME_MS && gap < best) { best = gap; frameMs.current = gap; }
      last = { time: f.mediaTime, count: f.presentedFrames };
      handle = v.requestVideoFrameCallback(seen);
    };
    if ("requestVideoFrameCallback" in v) handle = v.requestVideoFrameCallback(seen);
    return () => {
      for (const [name, run] of listen) v.removeEventListener(name, run);
      if (handle) v.cancelVideoFrameCallback(handle);
    };
  }, [videoUrl]);

  // A smooth clock while playing, and the jump back at the end of a loop.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const restart = () => { if (looping(loop)) { v.currentTime = loop.a / MS; void v.play().catch(() => {}); } };
    v.addEventListener("ended", restart);
    let frame = 0;
    const tick = () => {
      if (looping(loop) && v.currentTime * MS >= loop.b) v.currentTime = loop.a / MS;
      setAtMs(Math.round(v.currentTime * MS));
      frame = requestAnimationFrame(tick);
    };
    if (playing) frame = requestAnimationFrame(tick);
    return () => { v.removeEventListener("ended", restart); cancelAnimationFrame(frame); };
  }, [playing, loop]);

  // Other parts of the page can move the player to a moment.
  useEffect(() => onSeek((ms) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setAtMs(moveTo(v, ms));
    v.scrollIntoView({ block: "nearest" });
  }), []);

  const player = { atMs, lengthMs, aspect, playing, speed, loop, setLoop, setSpeed, seek, pause, toggle, step, nudge };
  return [videoRef, player] as const;
}
export type Player = ReturnType<typeof usePlayer>[1];
