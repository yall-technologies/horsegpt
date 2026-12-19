"use client";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";
import { callChannel, makesOffer, type CallKind } from "../domain/call";

// Phone-to-phone call over WebRTC. The private live channel call:<id> (members of a live call only, checked by the
// database) carries only offers, answers and network paths; audio and video go straight between phones (or through
// the relay once Kinnon has said go). Nothing is recorded.
type Ice = { urls: string[]; username?: string; credential?: string };
type Signal = { from: string; to: string; type: "offer" | "answer" | "ice"; data: RTCSessionDescriptionInit | RTCIceCandidateInit };
export type Peer = { link: string; stream: MediaStream | null; state: RTCPeerConnectionState; level: number };
const LEVEL_MS = 1000;

// `iceJson` is the helper list as text, so a page refresh with the same list never restarts the call.
export function useCallMesh(callId: string, me: string, kind: CallKind, iceJson: string) {
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [peers, setPeers] = useState<Record<string, Peer>>({});
  const [error, setError] = useState<string | null>(null);
  const pcs = useRef(new Map<string, RTCPeerConnection>());

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    const ice = JSON.parse(iceJson) as Ice[];
    const sb = supabaseBrowser();
    const ch = sb.channel(callChannel(callId), { config: { private: true, presence: { key: me }, broadcast: { self: false } } });
    const waiting = new Map<string, RTCIceCandidateInit[]>();
    const patch = (link: string, p: Partial<Peer>) => setPeers((all) => ({ ...all, [link]: { link, stream: null, state: "new", level: 0, ...all[link], ...p } }));
    const send = (to: string, type: Signal["type"], data: Signal["data"]) => void ch.send({ type: "broadcast", event: "signal", payload: { from: me, to, type, data } });

    function pcFor(other: string): RTCPeerConnection {
      const found = pcs.current.get(other);
      if (found) return found;
      const pc = new RTCPeerConnection({ iceServers: ice });
      stream?.getTracks().forEach((t) => stream && pc.addTrack(t, stream));
      pc.ontrack = (e) => patch(other, { stream: e.streams[0] ?? null });
      pc.onicecandidate = (e) => { if (e.candidate) send(other, "ice", e.candidate.toJSON()); };
      pc.onconnectionstatechange = () => patch(other, { state: pc.connectionState });
      pcs.current.set(other, pc);
      return pc;
    }
    async function flush(other: string, pc: RTCPeerConnection) {
      for (const c of waiting.get(other) ?? []) await pc.addIceCandidate(c).catch(() => undefined);
      waiting.delete(other);
    }
    async function onSignal(s: Signal) {
      if (s.to !== me) return;
      const pc = pcFor(s.from);
      if (s.type === "offer") {
        await pc.setRemoteDescription(s.data as RTCSessionDescriptionInit);
        await flush(s.from, pc);
        await pc.setLocalDescription(await pc.createAnswer());
        if (pc.localDescription) send(s.from, "answer", pc.localDescription.toJSON());
      } else if (s.type === "answer") {
        await pc.setRemoteDescription(s.data as RTCSessionDescriptionInit);
        await flush(s.from, pc);
      } else if (pc.remoteDescription) {
        await pc.addIceCandidate(s.data as RTCIceCandidateInit).catch(() => undefined);
      } else {
        waiting.set(s.from, [...(waiting.get(s.from) ?? []), s.data as RTCIceCandidateInit]);
      }
    }
    async function onPresence() {
      const here = Object.keys(ch.presenceState()).filter((k) => k !== me);
      for (const [link, pc] of pcs.current) if (!here.includes(link)) { pc.close(); pcs.current.delete(link); setPeers(({ [link]: _gone, ...rest }) => rest); }
      for (const other of here) {
        if (pcs.current.has(other) || !makesOffer(me, other)) continue;
        const pc = pcFor(other);
        await pc.setLocalDescription(await pc.createOffer());
        if (pc.localDescription) send(other, "offer", pc.localDescription.toJSON());
      }
    }
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true }, video: kind === "video" ? { facingMode: "user" } : false });
      } catch {
        setError(kind === "video" ? "We couldn't use the camera or microphone. Allow them for HorseGPT and try again." : "We couldn't use the microphone. Allow it for HorseGPT and try again.");
        return;
      }
      if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
      setLocal(stream);
      ch.on("broadcast", { event: "signal" }, ({ payload }) => void onSignal(payload as Signal).catch(() => undefined));
      ch.on("presence", { event: "sync" }, () => void onPresence().catch(() => undefined));
      ch.subscribe((st) => { if (st === "SUBSCRIBED") void ch.track({ at: Date.now() }); });
    })();
    // Loudest first: read each connection's incoming audio level once a second.
    const levels = setInterval(() => {
      for (const [link, pc] of pcs.current) {
        void pc.getStats().then((r) => r.forEach((x) => { if (x.type === "inbound-rtp" && x.kind === "audio") patch(link, { level: Number(x.audioLevel ?? 0) }); }));
      }
    }, LEVEL_MS);
    const open = pcs.current;
    return () => {
      stopped = true;
      clearInterval(levels);
      for (const pc of open.values()) pc.close();
      open.clear();
      stream?.getTracks().forEach((t) => t.stop());
      void sb.removeChannel(ch);
    };
  }, [callId, me, kind, iceJson]);

  // Swap the camera for a shared screen (or back) on every connection.
  async function swapVideo(track: MediaStreamTrack | null) {
    for (const pc of pcs.current.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === "video");
      await sender?.replaceTrack(track);
    }
  }

  return { local, peers: Object.values(peers), error, swapVideo };
}
