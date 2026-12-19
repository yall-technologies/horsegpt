"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icon, buttonClass, cx } from "@core/ui";
import type { CallKind, CallPerson } from "../domain/call";
import { callToolAction } from "../actions/call-tool-action";
import { useCallMesh } from "./use-call-mesh";
import { useVoiceCommands } from "./use-voice-commands";
import { CallTile } from "./call-tile";

// The live call (BarnLine M20 / M21): everyone's tiles with the loudest first, big Mute, Camera, Share screen, Raise
// hand (audio rooms), Voice commands and End. Weak or blocked networks say so plainly and offer a voice note.
const REFRESH_MS = 5000;

export function CallScreen({ callId, threadId, me, kind, people, iceJson, screenShare }: {
  callId: string; threadId: string; me: string; kind: CallKind; people: CallPerson[]; iceJson: string; screenShare: boolean;
}) {
  const router = useRouter();
  const mesh = useCallMesh(callId, me, kind, iceJson);
  const [muted, setMuted] = useState(false);
  const [camera, setCamera] = useState(kind === "video");
  const [sharing, setSharing] = useState(false);
  const end = useRef<HTMLFormElement>(null);
  const meNow = people.find((p) => p.me);
  const name = (link: string) => people.find((p) => p.link === link)?.name ?? "Member";

  useEffect(() => { const t = setInterval(() => router.refresh(), REFRESH_MS); return () => clearInterval(t); }, [router]);

  function setMic(off: boolean) {
    mesh.local?.getAudioTracks().forEach((t) => { t.enabled = !off; });
    setMuted(off);
  }
  function flipCamera() {
    mesh.local?.getVideoTracks().forEach((t) => { t.enabled = !camera; });
    setCamera(!camera);
  }
  async function share() {
    if (sharing) { await mesh.swapVideo(mesh.local?.getVideoTracks()[0] ?? null); setSharing(false); return; }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const track = screen.getVideoTracks()[0] ?? null;
      track?.addEventListener("ended", () => { void mesh.swapVideo(mesh.local?.getVideoTracks()[0] ?? null); setSharing(false); });
      await mesh.swapVideo(track);
      setSharing(true);
    } catch { /* the member closed the picker */ }
  }
  const voice = useVoiceCommands((c) => { if (c === "end") end.current?.requestSubmit(); else setMic(c === "mute"); });

  const sorted = [...mesh.peers].sort((a, b) => b.level - a.level);
  const failed = mesh.peers.some((p) => p.state === "failed");
  const weak = mesh.peers.some((p) => p.state === "disconnected");
  const big = buttonClass("secondary", "md", "min-h-14 min-w-14");
  return (
    <div className="grid gap-3">
      {mesh.error && <p role="alert" className="error-box">{mesh.error}</p>}
      {failed && (
        <p role="alert" className="error-box">This call can&rsquo;t connect on this network. <Link href={`/messages/${threadId}`} className="underline">Leave a voice note</Link> instead.</p>
      )}
      {weak && !failed && <p role="status" className="notice">Weak signal. Reconnecting…</p>}
      {sorted.length === 0 && !mesh.error && <p role="status" className="text-center text-[18px] font-semibold">{kind === "room" ? "No one else is here yet." : "Calling…"}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {sorted.map((p, i) => <CallTile key={p.link} stream={p.stream} name={name(p.link)} big={i === 0 && sorted.length > 1} video={kind === "video"} />)}
        {kind === "video" && mesh.local && <CallTile stream={mesh.local} name="You" big={false} muted video={camera || sharing} />}
      </div>
      {kind === "room" && (
        <p className="text-[15px] text-muted">{people.filter((p) => p.here).map((p) => `${p.name}${p.hand ? " (hand up)" : ""}`).join(", ")}</p>
      )}
      <div className="flex flex-wrap justify-center gap-3" aria-label="Call controls">
        <button type="button" onClick={() => setMic(!muted)} aria-pressed={muted} className={cx(big, muted && "bg-gold-soft")}><Icon name="mic" size={22} />{muted ? "Unmute" : "Mute"}</button>
        {kind === "video" && <button type="button" onClick={flipCamera} aria-pressed={!camera} className={big}><Icon name="camera" size={22} />{camera ? "Camera off" : "Camera on"}</button>}
        {kind === "video" && screenShare && <button type="button" onClick={() => void share()} aria-pressed={sharing} className={big}><Icon name="share" size={22} />{sharing ? "Stop sharing" : "Share screen"}</button>}
        {kind === "room" && (
          <form action={callToolAction}>
            <input type="hidden" name="call" value={callId} /><input type="hidden" name="tool" value={meNow?.hand ? "hand_down" : "hand_up"} />
            <button type="submit" className={big}>{meNow?.hand ? "Lower hand" : "Raise hand"}</button>
          </form>
        )}
        <button type="button" onClick={voice.toggle} aria-pressed={voice.on} className={big}>{voice.on ? "Voice commands on" : "Voice commands"}</button>
        <form ref={end} action={callToolAction}>
          <input type="hidden" name="call" value={callId} /><input type="hidden" name="thread" value={threadId} /><input type="hidden" name="tool" value="leave" />
          <button type="submit" className={buttonClass("danger", "md", "min-h-14")}><Icon name="close" size={22} />{kind === "room" ? "Leave" : "End call"}</button>
        </form>
      </div>
    </div>
  );
}
