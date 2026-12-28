"use client";
import { useEffect, useRef, useState } from "react";

const TICK_MS = 250, SECOND_MS = 1000;
const KINDS = { sound: ["audio/mp4", "audio/webm", "audio/ogg"], video: ["video/mp4", "video/webm"] } as const;
const ENDING: [RegExp, string][] = [[/audio\/mp4/, "m4a"], [/mp4/, "mp4"], [/ogg/, "ogg"]];
export type Recording = { blob: Blob; name: string; seconds: number };

/** Records sound (or the picture and sound of a stream handed in) on this phone. Nothing leaves it until it is sent. */
export function useRecorder(onDone: (r: Recording) => void, mostSeconds: number) {
  const rec = useRef<MediaRecorder | null>(null);
  const own = useRef<MediaStream | null>(null), gone = useRef(false);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const stop = () => { if (rec.current?.state === "recording") rec.current.stop(); };
  useEffect(() => { gone.current = false; return () => { gone.current = true; rec.current = null; own.current?.getTracks().forEach((t) => t.stop()); }; }, []);

  async function start(given?: MediaStream) {
    setProblem(null);
    if (typeof MediaRecorder === "undefined" || (!given && !navigator.mediaDevices?.getUserMedia)) return setProblem("This browser can't record. Pick a file instead.");
    try {
      const stream = given ?? await navigator.mediaDevices.getUserMedia({ audio: true });
      if (gone.current) { if (!given) stream.getTracks().forEach((t) => t.stop()); return; } // they left while the browser asked
      if (!given) own.current = stream;
      const type = KINDS[stream.getVideoTracks().length ? "video" : "sound"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined), parts: Blob[] = [], from = Date.now();
      const tick = setInterval(() => { const s = Math.round((Date.now() - from) / SECOND_MS); setSeconds(s); if (s >= mostSeconds) stop(); }, TICK_MS);
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = () => {
        clearInterval(tick);
        own.current?.getTracks().forEach((t) => t.stop());
        if (rec.current !== r) return;
        const blob = new Blob(parts, { type: (r.mimeType || type || "audio/webm").split(";")[0] });
        setSeconds(null);
        onDone({ blob, seconds: Math.max(1, Math.round((Date.now() - from) / SECOND_MS)), name: `recording.${ENDING.find(([k]) => k.test(blob.type))?.[1] ?? "webm"}` });
      };
      rec.current = r;
      setSeconds(0);
      r.start(SECOND_MS);
    } catch { setProblem("We couldn't use the microphone. Allow it for HorseGPT in your browser, or pick a file instead."); }
  }
  return { recording: seconds !== null, seconds: seconds ?? 0, problem, start, stop };
}
