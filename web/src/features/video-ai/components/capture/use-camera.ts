"use client";
import { useCallback, useEffect, useRef, useState } from "react";

const WIDE = 1920;
const TALL = 1080;
const RATE = 60;

export type CameraState = "off" | "asking" | "on" | "refused" | "missing" | "failed";

async function openCamera(): Promise<MediaStream> {
  const video: MediaTrackConstraints = { facingMode: { ideal: "environment" }, width: { ideal: WIDE }, height: { ideal: TALL }, frameRate: { ideal: RATE } };
  // Sound is nice to have: a phone that won't give the microphone still films.
  return navigator.mediaDevices.getUserMedia({ video, audio: true }).catch(() => navigator.mediaDevices.getUserMedia({ video }));
}

/** The rear camera, the rate it really gives, and a screen that stays awake while it is on. */
export function useCamera() {
  const [state, setState] = useState<CameraState>("off");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [rate, setRate] = useState<number | null>(null);
  const alive = useRef(true);
  const current = useRef<MediaStream | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; current.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setState("missing"); return; }
    setState("asking");
    try {
      const s = await openCamera();
      if (!alive.current) { s.getTracks().forEach((t) => t.stop()); return; }
      current.current = s;
      setStream(s);
      setRate(s.getVideoTracks()[0]?.getSettings().frameRate ?? null);
      setState("on");
    } catch (e) {
      const name = (e as Error).name;
      setState(name === "NotAllowedError" || name === "SecurityError" ? "refused" : name === "NotFoundError" || name === "OverconstrainedError" ? "missing" : "failed");
    }
  }, []);

  useEffect(() => {
    if (state !== "on" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const keep = () => {
      if (document.visibilityState !== "visible") return;
      navigator.wakeLock.request("screen").then((l) => { if (over) void l.release(); else lock = l; }, () => {});
    };
    keep();
    document.addEventListener("visibilitychange", keep);
    return () => { over = true; document.removeEventListener("visibilitychange", keep); void lock?.release(); };
  }, [state]);

  const show = useCallback((v: HTMLVideoElement | null) => { if (v && v.srcObject !== stream) v.srcObject = stream; }, [stream]);
  return { state, stream, rate, start, show };
}
