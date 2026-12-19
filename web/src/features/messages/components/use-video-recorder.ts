"use client";
import { useEffect, useRef, useState } from "react";
import { MS_PER_SECOND } from "../domain/media";

// Records a round video note with the front camera (camera and microphone asked at the first tap) and stops at the
// admin-set longest length. `live` is the camera picture to show while recording.
const TICK_MS = 250;
const VIDEO_TYPES = ["video/webm", "video/mp4"];

export type VideoClip = { blob: Blob; seconds: number; type: string };

export function useVideoRecorder(maxSeconds: number) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [clip, setClip] = useState<VideoClip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const started = useRef(0);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => {
      const s = Math.round((Date.now() - started.current) / MS_PER_SECOND);
      setSeconds(s);
      if (s >= maxSeconds && rec.current?.state === "recording") rec.current.stop();
    }, TICK_MS);
    return () => clearInterval(t);
  }, [recording, maxSeconds]);

  async function start() {
    setError(null);
    setClip(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This phone or browser can't record video here. Send a photo or voice message instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: true });
      setLive(stream);
      const type = VIDEO_TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setLive(null);
        const kind = (r.mimeType || type || VIDEO_TYPES[0] || "").split(";")[0] ?? "";
        const secs = Math.max(1, Math.round((Date.now() - started.current) / MS_PER_SECOND));
        setClip({ blob: new Blob(chunks, { type: kind }), seconds: secs, type: kind });
        setRecording(false);
      };
      started.current = Date.now();
      setSeconds(0);
      r.start(MS_PER_SECOND);
      rec.current = r;
      setRecording(true);
    } catch {
      setError("We couldn't use the camera. Allow camera and microphone access for HorseGPT, or send a photo.");
    }
  }

  function stop() {
    if (rec.current?.state === "recording") rec.current.stop();
  }

  return { recording, seconds, clip, error, live, start, stop, clear: () => setClip(null) };
}
