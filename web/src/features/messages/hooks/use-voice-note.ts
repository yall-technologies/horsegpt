"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const TICK_MS = 250;
const SECOND = 1000;
const TYPES = ["audio/webm", "audio/mp4", "audio/ogg"];
const ENDING: Record<string, string> = { "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/webm": "webm" };
export type VoiceClip = { file: File; seconds: number };

/** Records one voice message. Stops by itself at Admin's limit; cancel throws the recording away. */
export function useVoiceNote(maxSeconds: number, done: (clip: VoiceClip) => void) {
  const [seconds, setSeconds] = useState<number | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const rec = useRef<{ r: MediaRecorder; keep: boolean; started: number } | null>(null);
  const finish = useRef(done);
  useEffect(() => { finish.current = done; }, [done]);

  const stop = useCallback((keep: boolean) => {
    if (!rec.current) return;
    rec.current.keep = keep;
    if (rec.current.r.state !== "inactive") rec.current.r.stop();
  }, []);
  useEffect(() => () => stop(false), [stop]);

  const on = seconds !== null;
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => {
      const s = Math.floor((Date.now() - (rec.current?.started ?? Date.now())) / SECOND);
      setSeconds(s);
      if (s >= maxSeconds) stop(true);
    }, TICK_MS);
    return () => clearInterval(t);
  }, [on, maxSeconds, stop]);

  async function start() {
    setTrouble(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { setTrouble("This browser can't record. Send an audio file instead."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const parts: Blob[] = [];
      const run = { r, keep: true, started: Date.now() };
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        rec.current = null;
        setSeconds(null);
        const kind = /^[^;]+/.exec(r.mimeType || "audio/webm")?.[0] ?? "audio/webm";
        const long = Math.max(1, Math.round((Date.now() - run.started) / SECOND));
        if (run.keep && parts.length) finish.current({ file: new File(parts, `voice-message.${ENDING[kind] ?? "webm"}`, { type: kind }), seconds: Math.min(long, maxSeconds) });
      };
      rec.current = run;
      setSeconds(0);
      r.start(SECOND);
    } catch {
      setTrouble("The microphone is off for this site. Allow it in your browser, then try again.");
    }
  }
  return { seconds, trouble, start, stop };
}
