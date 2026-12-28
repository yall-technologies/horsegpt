// Sends or plays a live over WebRTC with one web request (the WHIP and WHEP standards).
const GATHER_MS = 2000;
const NEAR = [{ urls: "stun:stun.cloudflare.com:3478" }];

const gathered = (pc: RTCPeerConnection) => new Promise<void>((done) => {
  if (pc.iceGatheringState === "complete") return done();
  const stop = setTimeout(done, GATHER_MS);
  pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(stop); done(); } });
});

/** Agrees with the other side, and leaves no connection open when that fails. */
async function agree(pc: RTCPeerConnection, url: string) {
  try { await offer(pc, url); } catch (e) { pc.close(); throw e; }
}
async function offer(pc: RTCPeerConnection, url: string) {
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/sdp" }, body: pc.localDescription?.sdp ?? "" });
  if (!r.ok) throw new Error("The live didn't connect. Check your signal and try again.");
  await pc.setRemoteDescription({ type: "answer", sdp: await r.text() });
}

export async function sendLive(url: string, stream: MediaStream): Promise<RTCPeerConnection> {
  const pc = new RTCPeerConnection({ iceServers: NEAR, bundlePolicy: "max-bundle" });
  stream.getTracks().forEach((t) => pc.addTransceiver(t, { direction: "sendonly" }));
  await agree(pc, url);
  return pc;
}

export async function playLive(url: string, soundOnly: boolean, show: (s: MediaStream) => void): Promise<RTCPeerConnection> {
  const pc = new RTCPeerConnection({ iceServers: NEAR, bundlePolicy: "max-bundle" }), all = new MediaStream();
  pc.ontrack = (e) => { all.addTrack(e.track); show(all); };
  if (!soundOnly) pc.addTransceiver("video", { direction: "recvonly" });
  pc.addTransceiver("audio", { direction: "recvonly" });
  await agree(pc, url);
  return pc;
}
