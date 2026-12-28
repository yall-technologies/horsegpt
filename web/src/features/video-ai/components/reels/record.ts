import { bestOf, clipRange, clipType, SHAPES } from "../../domain/reel";
import { drawCard, drawRun } from "./draw-frame";
import type { Rig } from "./rig";
import { NEW_EDIT, type ReelLook, type ReelRun, type RunEdit } from "./types";
import { MS_PER_SECOND } from "../../domain/units";

// Records the clip from the canvas while the real videos play. Only real video pictures go in.
const FPS = 30;
const CARD_MS = 2500;
const STALL_MS = 15000;
const CAN_PLAY = 3; // HTMLMediaElement.HAVE_FUTURE_DATA
const HAS_FACTS = 1; // HTMLMediaElement.HAVE_METADATA
const NO_PLAY = "A video wouldn't play here. Check your signal, or turn the sound off and try again.";

type Job = { rig: Rig; canvas: HTMLCanvasElement; runs: ReelRun[]; look: ReelLook; edits: Record<string, RunEdit>; signal: AbortSignal; onProgress: (p: number) => void };

/** Runs step on every screen frame until it says it is done. */
function eachFrame(signal: AbortSignal, step: () => boolean) {
  return new Promise<void>((resolve, reject) => {
    const tick = () => {
      try {
        if (signal.aborted) throw signal.reason;
        if (step()) resolve();
        else requestAnimationFrame(tick);
      } catch (e) {
        reject(e);
      }
    };
    tick();
  });
}

/** Waits for something about a video, giving up when it takes too long. */
function until(v: HTMLVideoElement, signal: AbortSignal, done: () => boolean) {
  const from = performance.now();
  return eachFrame(signal, () => {
    if (v.error || performance.now() - from > STALL_MS) throw new Error("A video didn't load. Check your signal and try again.");
    return done();
  });
}

export async function recordClip({ rig, canvas, runs, look, edits, signal, onProgress }: Job): Promise<{ blob: Blob; ext: string }> {
  const type = clipType((t) => MediaRecorder.isTypeSupported(t));
  const ctx = canvas.getContext("2d");
  if (!type || !ctx) throw new Error("This browser can't make a video clip. Try the newest Chrome or Safari.");
  canvas.width = SHAPES[look.shape].width;
  canvas.height = SHAPES[look.shape].height;
  const stream = canvas.captureStream(FPS);
  rig.sound?.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const recorder = new MediaRecorder(stream, { mimeType: type.mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const hold = () => { if (recorder.state === "recording") { recorder.pause(); rig.song?.pause(); } };
  const roll = async () => {
    if (recorder.state === "recording") return;
    if (recorder.state === "paused") recorder.resume(); else recorder.start();
    await rig.song?.play().catch(() => { throw new Error("The music didn't play. Try again with no music."); });
  };
  const best = bestOf(runs.map((r) => ({ ...r, official_ms: r.officialMs, video_ms: r.videoMs })));
  const parts = runs.length + (best ? 1 : 0);

  try {
    for (const [i, run] of runs.entries()) {
      const v = rig.videos[i];
      if (!v) continue;
      const range = clipRange(run.startMs, run.finishMs), edit = edits[run.logId] ?? NEW_EDIT;
      await until(v, signal, () => v.readyState >= HAS_FACTS);
      v.currentTime = range.fromMs / MS_PER_SECOND;
      await until(v, signal, () => !v.seeking && v.readyState >= CAN_PLAY);
      drawRun(ctx, v, run, look, edit);
      await v.play().catch(() => { throw new Error(NO_PLAY); });
      await roll();
      const end = range.toMs === null ? v.duration : Math.min(range.toMs / MS_PER_SECOND, v.duration);
      let last = v.currentTime, moved = performance.now();
      await eachFrame(signal, () => {
        const now = performance.now();
        if (v.currentTime !== last) { last = v.currentTime; moved = now; }
        if (v.error || now - moved > STALL_MS) throw new Error("A video stopped loading. Check your signal and try again.");
        if (v.ended || v.currentTime >= end) return true;
        // Don't record a frozen picture while the video catches up.
        if (v.readyState < CAN_PLAY) hold();
        else {
          roll().catch(() => {}); // the first roll already proved the music plays
          drawRun(ctx, v, run, look, edit);
          onProgress((i + Math.max(0, v.currentTime - range.fromMs / MS_PER_SECOND) / (end - range.fromMs / MS_PER_SECOND)) / parts);
        }
        return false;
      });
      v.pause();
      hold();
    }
    if (best) {
      drawCard(ctx, best, look);
      await roll();
      const from = performance.now();
      await eachFrame(signal, () => {
        drawCard(ctx, best, look); // painted every frame so the recording keeps going
        const share = (performance.now() - from) / CARD_MS;
        onProgress((runs.length + Math.min(1, share)) / parts);
        return share >= 1;
      });
    }
    if (recorder.state === "inactive") throw new Error("Nothing was recorded. Try again.");
    await new Promise<void>((resolve) => { recorder.onstop = () => resolve(); recorder.stop(); });
    const blob = new Blob(chunks, { type: type.mime.split(";")[0] });
    if (!blob.size) throw new Error("Nothing was recorded. Try again.");
    return { blob, ext: type.ext };
  } finally {
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
  }
}
