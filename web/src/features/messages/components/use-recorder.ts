"use client";
import { useEffect, useRef, useState } from "react";
import { MS_PER_SECOND } from "../domain/attachment";

// Records a voice message on the phone (microphone asked at the first tap), stops at the admin-set longest length,
// and keeps the live words when the browser can hear them (the transcript; empty when it can't).
type Recognition = { continuous: boolean; interimResults: boolean; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; start(): void; stop(): void };
type RecognitionCtor = new () => Recognition;
const TICK_MS = 250;
const AUDIO_TYPES = ["audio/webm", "audio/mp4", "audio/ogg"];

export type Clip = { blob: Blob; seconds: number; type: string; transcript: string };

export function useRecorder(maxSeconds: number) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<Clip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const words = useRef<Recognition | null>(null);
  const text = useRef("");
  const started = useRef(0);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      const s = Math.round((Date.now() - started.current) / MS_PER_SECOND);
      setSeconds(s);
      if (s >= maxSeconds) {
        words.current?.stop();
        if (rec.current?.state === "recording") rec.current.stop();
      }
    }, TICK_MS);
    return () => clearInterval(t);
  }, [recording, maxSeconds]);

  async function start() {
    setError(null);
    setClip(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This phone or browser can't record here. Type your message instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = AUDIO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const kind = (r.mimeType || type || AUDIO_TYPES[0] || "").split(";")[0] ?? "";
        const secs = Math.max(1, Math.round((Date.now() - started.current) / MS_PER_SECOND));
        setClip({ blob: new Blob(chunks, { type: kind }), seconds: secs, type: kind, transcript: text.current.trim() });
        setRecording(false);
      };
      text.current = "";
      const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
      const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
      if (Ctor) {
        const s = new Ctor();
        s.continuous = true;
        s.interimResults = false;
        s.onresult = (e) => { text.current = Array.from(e.results).map((x) => x[0]?.transcript ?? "").join(" "); };
        s.start();
        words.current = s;
      }
      started.current = Date.now();
      setSeconds(0);
      r.start(MS_PER_SECOND);
      rec.current = r;
      setRecording(true);
    } catch {
      setError("We couldn't use the microphone. Allow microphone access for HorseGPT, or type your message.");
    }
  }

  function stop() {
    words.current?.stop();
    words.current = null;
    if (rec.current?.state === "recording") rec.current.stop();
  }

  return { recording, seconds, clip, error, start, stop, clear: () => setClip(null) };
}
