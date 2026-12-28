"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui/button";
import type { Live } from "@/lib/social-more";
import { postHome } from "../domain/post-home";
import { sendPostFile } from "../domain/post-files-send";
import { sendLive } from "../domain/web-rtc";
import { useRecorder, type Recording } from "./use-recorder";

const LONGEST = 43_200, REPLAY_MB = 500;
const NO_CAMERA = "We couldn't use the camera or microphone. Allow them for HorseGPT in your browser, then try again.";

async function tell<T>(body: object): Promise<T> {
  const r = await fetch("/api/posts/live", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const said = (await r.json().catch(() => ({}))) as T & { error?: string };
  if (!r.ok) throw new Error(said.error ?? "That didn't go through. Check your signal and try again.");
  return said;
}

/** Goes live from this phone, and keeps the recording as the replay when the host ends it. It stays on the page after the end, until the replay is sent. */
export function PhoneLive({ post, page, soundOnly, host, state: now }: { post: string; page?: string; soundOnly: boolean; host: boolean; state: Live["state"] }) {
  const router = useRouter();
  const view = useRef<HTMLVideoElement>(null), line = useRef<RTCPeerConnection | null>(null), mine = useRef<MediaStream | null>(null);
  const [state, setState] = useState<"off" | "starting" | "on" | "saving">("off");
  const [error, setError] = useState<string | null>(null);
  const [waits, setWaits] = useState(false), gone = useRef(false);
  const hangUp = () => { line.current?.close(); line.current = null; mine.current?.getTracks().forEach((t) => t.stop()); mine.current = null; };
  async function keep(r: Recording) {
    hangUp();
    try { const { waiting } = await tell<{ waiting?: boolean }>({ what: "replay", post, path: await sendPostFile(`${await postHome({ page })}/${post}`, r.blob, r.name, REPLAY_MB), seconds: r.seconds }); setWaits(waiting === true); } catch (e) { setError(`The replay wasn't saved. ${e instanceof Error ? e.message : ""}`); }
    setState("off");
    router.refresh();
  }
  const rec = useRecorder((r) => void keep(r), LONGEST);
  useEffect(() => { gone.current = false; return () => { gone.current = true; hangUp(); }; }, []);

  async function start() {
    setState("starting"); setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: soundOnly ? false : { facingMode: "environment" } }).catch(() => { throw new Error(NO_CAMERA); });
      if (gone.current) return stream.getTracks().forEach((t) => t.stop()); // they left while the browser asked
      mine.current = stream;
      if (!soundOnly && !stream.getVideoTracks().length) throw new Error(NO_CAMERA); // a browser may hand back sound alone when the camera is blocked
      if (view.current) view.current.srcObject = stream;
      const { sendTo } = await tell<{ sendTo: string }>({ what: "open", post });
      line.current = await sendLive(sendTo, stream);
      if (host && now === "soon") await tell({ what: "start", post });
      if (host) void rec.start(stream);
      setState("on");
      router.refresh();
    } catch (e) { hangUp(); setState("off"); setError(e instanceof Error ? e.message : NO_CAMERA); }
  }
  async function end() {
    try { await tell({ what: host ? "end" : "leave", post }); } catch (e) { return setError(e instanceof Error ? e.message : null); }
    if (rec.recording) { setState("saving"); rec.stop(); } else { hangUp(); setState("off"); router.refresh(); }
  }
  return (
    <div className="grid gap-2">
      <video ref={view} autoPlay playsInline muted aria-label="Your camera" className={state === "off" || soundOnly ? "hidden" : "aspect-video w-full rounded-[14px] bg-ink object-cover"} />
      {state === "saving" ? <p role="status">Saving the replay. Keep this page open.</p>
        : state === "on" ? <Button variant="danger" icon="stop" onClick={() => void end()} className="justify-self-start">{host ? "End the live" : "Stop talking"}</Button>
        : now !== "ended" && <Button variant="primary" icon={soundOnly ? "mic" : "video"} disabled={state === "starting"} onClick={() => void start()} className="justify-self-start">{state === "starting" ? "Starting…" : host ? "Go live from this phone" : "Join with this phone"}</Button>}
      {waits && <p role="status">Sent. A group admin puts it up after a look.</p>}
      {error && <p role="alert" className="error-box">{error}</p>}
    </div>
  );
}
