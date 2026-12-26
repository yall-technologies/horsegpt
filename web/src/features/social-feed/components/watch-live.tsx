"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { playLive } from "../domain/web-rtc";

/** One person's camera or voice on a live, as it happens. Sound starts with a tap: phones don't allow it before. */
export function WatchLive({ url, name, soundOnly }: { url: string; name: string; soundOnly: boolean }) {
  const el = useRef<HTMLVideoElement>(null), line = useRef<RTCPeerConnection | null>(null);
  const [state, setState] = useState<"idle" | "joining" | "on" | "failed">("idle");
  useEffect(() => () => line.current?.close(), [url]);
  async function join() {
    setState("joining");
    try {
      line.current = await playLive(url, soundOnly, (s) => { if (el.current) { el.current.srcObject = s; void el.current.play().catch(() => undefined); } });
      line.current.onconnectionstatechange = () => { if (line.current?.connectionState === "failed") setState("failed"); };
      setState("on");
    } catch { setState("failed"); }
  }
  return (
    <div className="grid gap-2">
      <video ref={el} playsInline controls={state === "on"} aria-label={`${name}, live`} className={soundOnly ? "h-12 w-full" : "aspect-video w-full rounded-[14px] bg-ink"} />
      {state !== "on" && <Button variant="primary" size="sm" icon="play" disabled={state === "joining"} onClick={() => void join()} className="justify-self-start">{state === "joining" ? "Connecting…" : soundOnly ? `Listen to ${name}` : `Watch ${name}`}</Button>}
      {state === "failed" && <p role="alert" className="error-box">The live didn&rsquo;t connect. Check your signal and try again.</p>}
    </div>
  );
}
