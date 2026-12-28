"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { maxBytes, recorderType, VIDEO_MIME } from "../../domain/capture";

const LOOKS_PER_SLICE = 4;

const MS = 1000;
const SLICE_MS = 1000;
const BITS_PER_SECOND = 8_000_000;

export type RecordPhase = "idle" | "counting" | "recording";
export type Recording = { file: File; seconds: number };

/** Records the camera, after a countdown if one is picked, and stops at the longest length or size allowed. */
export function useRecorder(stream: MediaStream | null, limits: { maxSeconds: number; maxMb: number }, done: (r: Recording) => void, fail: (words: string) => void) {
  const [phase, setPhase] = useState<RecordPhase>("idle");
  const [left, setLeft] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const alive = useRef(true);
  const clear = () => { if (timer.current) clearInterval(timer.current); timer.current = null; };

  const stop = useCallback(() => {
    clear();
    if (recorder.current?.state === "recording") recorder.current.stop();
    else setPhase("idle");
  }, []);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clear(); if (recorder.current?.state === "recording") recorder.current.stop(); };
  }, []);

  function record() {
    if (!stream) return;
    const type = typeof MediaRecorder === "undefined" ? null : recorderType((t) => MediaRecorder.isTypeSupported(t));
    if (!type) { setPhase("idle"); fail("This browser can't record here. Film with your phone's camera, then add the video below."); return; }
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: BITS_PER_SECOND });
    const pieces: Blob[] = [];
    let bytes = 0;
    const began = Date.now();
    rec.ondataavailable = (e) => {
      pieces.push(e.data);
      bytes += e.data.size;
      // Stop a little short of the size limit, while the last piece still fits.
      if (rec.state === "recording" && bytes + 2 * (e.data.size || 0) > maxBytes(limits.maxMb)) stop();
    };
    rec.onstop = () => {
      if (!alive.current) return;
      setPhase("idle");
      const ext = type.startsWith(VIDEO_MIME.mp4) ? "mp4" : "webm";
      if (!bytes) { fail("Nothing was recorded. Try again."); return; }
      done({ file: new File(pieces, `run-${began}.${ext}`, { type: VIDEO_MIME[ext] }), seconds: (Date.now() - began) / MS });
    };
    rec.onerror = () => { stop(); fail("The recording stopped by itself. Try again."); };
    recorder.current = rec;
    rec.start(SLICE_MS);
    setSeconds(0);
    setPhase("recording");
    timer.current = setInterval(() => {
      const gone = (Date.now() - began) / MS;
      setSeconds(Math.floor(gone));
      if (limits.maxSeconds > 0 && gone >= limits.maxSeconds) stop();
    }, SLICE_MS / LOOKS_PER_SLICE);
  }

  function start(countdown: number) {
    if (phase !== "idle") return;
    if (countdown <= 0) { record(); return; }
    const goAt = Date.now() + countdown * MS;
    setLeft(countdown);
    setPhase("counting");
    timer.current = setInterval(() => {
      const wait = Math.ceil((goAt - Date.now()) / MS);
      setLeft(wait);
      if (wait <= 0) { clear(); record(); }
    }, SLICE_MS / LOOKS_PER_SLICE);
  }

  return { phase, left, seconds, start, stop };
}
