"use client";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { dropRepeats, lineCrossing, newTrack, trackStep, type Pt } from "../domain/run-clock";
import { canReadFrames, readFrames } from "./read-frames";
import { barrelGates, type BarrelResult } from "./barrel-detect";
import { videoProblem } from "./media";
import { BARRELS, SPLITS_ON, STEP_TEXT, type BarM, type LineM, type NPt, type Result, type Step } from "./run-clock-core";
import { RunClockResult } from "./run-clock-result";
import { marksFrom } from "../domain/run-clock-save";
import { ClockOverlay, type ReadVideo } from "./capture/clock-overlay";
import type { Part } from "./capture/clip-review";
import { FrameBar } from "./capture/frame-bar";
import { PatternPicker } from "./capture/pattern-picker";
import { SaveRunForm } from "./capture/save-run-form";
import { useRunDetails, type FormSetup, type PatternChoice } from "./capture/use-run-details";
import { need } from "@core/data/need";
import { WIDE } from "../domain/units";

/** A hair past a frame's own time, so the video shows that frame and not the one before. */
const INTO_FRAME_S = 0.001, SAME_FRAME_S = 0.0005;
const FRAMES_LEAST = 20, BARREL_COUNT = 3;
/** Where the slider starts for each line mark, as a part of the video. */
const START_GUESS = 0.08, FINISH_GUESS = 0.9;
/** The page gets a breath after this many frames, so it doesn't freeze. */
const REST_EVERY = 15;

const MS = 1000;
// Time a barrel run from the video itself. Every real frame is read on this phone or laptop (nothing is
// sent to time it), the member marks the timer line near the start and near the finish (two taps each) and, if they
// want splits, taps each barrel. The clock starts and stops when the horse's nose crosses the line, placed
// between two real frames by straight-line math. See domain/run-clock.ts for the method.


type Props = FormSetup & {
  userId: string; findBarrels: boolean; angleOf?: string | null;
  /** A video already in memory, from the filming screen, and the part of it the run is in. */
  file?: File; part?: Part | null;
  /** The pattern already picked there, and the ref that keeps that video from being saved twice. */
  initial?: PatternChoice; clientRef?: string;
  /** Given by the filming screen, which stays open. It gets the saved run's id, or null when the member wants another video. */
  onDone?: (logId: string | null) => void;
};

export function RunClockForm({ userId, findBarrels, angleOf = null, file: given, part, initial, clientRef, onDone, ...setup }: Props) {
  const { rules } = setup;
  const router = useRouter();
  const id = useId();
  const { details, change, threeTurns } = useRunDetails(setup, initial);
  const [step, setStep] = useState<Step>("pick");
  const [src, setSrc] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [frameCount, setFrameCount] = useState(0);
  const [i, setI] = useState(0);
  const [start, setStart] = useState<LineM | null>(null);
  const [finish, setFinish] = useState<LineM | null>(null);
  const [barrels, setBarrels] = useState<BarM[]>([null, null, null]);
  const [result, setResult] = useState<Result | null>(null);
  const [video, setVideo] = useState<{ file: File; ref: string } | null>(null);
  const splitsOn = SPLITS_ON && findBarrels && threeTurns;
  const [read, setRead] = useState<ReadVideo>({ frames: [], w: 0, h: 0, skipped: 0, tr: null });
  const viewer = useRef<HTMLVideoElement>(null);
  const [aspect, setAspect] = useState(WIDE);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  // show frame i in the viewer
  useEffect(() => {
    const v = viewer.current, f = read.frames[i];
    if (!v || !f) return;
    if (Math.abs(v.currentTime - f.t) > SAME_FRAME_S) v.currentTime = f.t + INTO_FRAME_S;
  }, [i, step, read]);

  async function pick(file: File | undefined) {
    setError(null); setResult(null); setStart(null); setFinish(null); setBarrels([null, null, null]);
    if (!file) return;
    const problem = videoProblem(file, { maxMb: rules.maxMb });
    if (problem) { setError(problem); return; }
    if (!canReadFrames()) { setError("This browser can't read a video frame by frame. Use Chrome, Safari or Edge from the last two years."); return; }
    const url = URL.createObjectURL(file);
    setVideo({ file, ref: file === given && clientRef ? clientRef : crypto.randomUUID() });
    setSrc(url); setFileName(file.name); setStep("reading"); setProgress(0);
    try {
      const r = await readFrames(url, setProgress);
      const frames = dropRepeats(r.frames);
      if (frames.length < FRAMES_LEAST) throw new Error("That video is too short to time a run.");
      const long = videoProblem(file, { maxSeconds: rules.maxSeconds, seconds: need(frames[frames.length - 1], "last frame").t - need(frames[0], "first frame").t });
      if (long) throw new Error(long);
      setRead({ frames, w: r.w, h: r.h, skipped: r.skipped, tr: null });
      setAspect(r.w / r.h);
      setFrameCount(frames.length);
      setI(Math.max(0, part ? frames.findIndex((f) => f.t >= part.from) : Math.min(frames.length - 1, Math.round(frames.length * START_GUESS))));
      setStep("start");
    } catch (e) {
      setError((e as Error).message);
      setStep("pick");
    }
  }

  const openGiven = useEffectEvent(() => void pick(given));
  useEffect(() => {
    if (!given) return;
    const t = setTimeout(openGiven, 0);
    return () => clearTimeout(t);
  }, [given]);

  const frames = read.frames;
  const tAt = (k: number) => frames[k]?.t ?? 0;
  const bIndex = BARRELS.indexOf(step as (typeof BARRELS)[number]);

  function tap(e: React.MouseEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const p = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    if (step === "start" || step === "finish") {
      const set = step === "start" ? setStart : setFinish;
      const cur = step === "start" ? start : finish;
      const pts = cur && cur.frame === i && cur.pts.length < 2 ? [...cur.pts, p] : [p];
      set({ frame: i, pts });
    } else if (bIndex >= 0) {
      setBarrels((b) => b.map((x, k) => (k === bIndex ? { frame: i, p } : x)));
    }
  }

  async function timeIt() {
    const d = read;
    if (!start || start.pts.length < 2 || !finish || finish.pts.length < 2) return;
    setStep("timing"); setProgress(0); setError(null);
    const tr = newTrack();
    for (let k = 1; k < d.frames.length; k++) {
      trackStep(tr, d.frames, k, d.w, d.h);
      if (k % REST_EVERY === 0) { setProgress(k / d.frames.length); await new Promise((r) => setTimeout(r, 0)); }
    }
    setRead({ ...d, tr });
    const px = (p: NPt): Pt => ({ x: p.x * d.w, y: p.y * d.h });
    const s = lineCrossing(d.frames, tr, d.w, { frame: start.frame, a: px(need(start.pts[0], "start.pts[0]")), b: px(need(start.pts[1], "start.pts[1]")) });
    const f = lineCrossing(d.frames, tr, d.w, { frame: finish.frame, a: px(need(finish.pts[0], "finish.pts[0]")), b: px(need(finish.pts[1], "finish.pts[1]")) });
    let bs: (BarrelResult | null)[] = [null, null, null];
    if (splitsOn && barrels.some(Boolean) && src) {
      setStep("barrels"); setProgress(0);
      try {
        bs = await barrelGates(src, d.frames, tr, d.w, d.h, barrels.map((b) => (b ? { frame: b.frame, p: px(b.p) } : null)), setProgress);
      } catch (e) {
        setError(`Barrels: ${(e as Error).message || "the horse finder couldn't start on this device"}. The run time below doesn't need them.`);
        bs = barrels.map((b) => (b ? { found: false, t: need(d.frames[b.frame], "d.frames[b.frame]").t, plusMinus: 0, frame: b.frame, note: "not checked" } : null));
      }
    }
    const span = need(d.frames[d.frames.length - 1], "d.frames[d.frames.length - 1]").t - need(d.frames[0], "d.frames[0]").t;
    setResult({ start: s, finish: f, barrels: bs, fps: span > 0 ? (d.frames.length - 1) / span : 0, skipped: d.skipped });
    setStep("done");
    if (s.found) setI(s.frameBefore);
  }

  const ok = result && result.start.found && result.finish.found && result.finish.t > result.start.t;
  const totalS = ok ? result!.finish.t - result!.start.t : null;
  const totalPm = ok ? Math.hypot(result!.start.plusMinus, result!.finish.plusMinus) : null;
  const bTimes = result?.barrels ?? [];
  const allBarrels = ok && bTimes.length === BARREL_COUNT && bTimes.every((b) => b?.found) && bTimes.every((b, k) => b!.t > (k ? bTimes[k - 1]!.t : result!.start.t)) && bTimes[2]!.t < result!.finish.t;
  const splitsS = splitsOn && allBarrels ? [result!.start.t, ...bTimes.map((b) => b!.t), result!.finish.t].slice(1).map((v, k, arr) => v - (k ? (arr[k - 1] ?? 0) : result!.start.t)) : null;

  // Barrel marks are left off a run whose pattern doesn't have three turns.
  const timing = () => {
    if (!result || !ok) return null;
    const at = (s: number) => Math.round(s * MS);
    return {
      fps: result.fps ? Math.round(result.fps * MS) / MS : null, start_ms: at(result.start.t), finish_ms: at(result.finish.t), video_ms: at(result.finish.t) - at(result.start.t),
      plus_minus_ms: Math.max(1, at(totalPm ?? 0)), splits: splitsS?.map(at) ?? null, marks: marksFrom(splitsOn ? result : { ...result, barrels: [null, null, null] }),
    };
  };
  const saved = timing();
  const nextFinishFrame = () => {
    const end = part ? frames.findLastIndex((f) => f.t <= part.to) : Math.round(frameCount * FINISH_GUESS);
    setI(Math.max(0, Math.min(frameCount - 1, end)));
  };

  const canNext = step === "start" ? start?.pts.length === 2 : step === "finish" ? finish?.pts.length === 2 : true;
  const nextStep: Record<string, Step> = { start: "finish", finish: "b1", b1: "b2", b2: "b3" };

  return (
    <div className="grid gap-5">
      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}

      {step === "pick" && (
        <div className="grid gap-4">
          <PatternPicker id={id} patterns={setup.patterns} details={details} change={change} />
          <Field label="Video of the run" htmlFor={`${id}-file`} hint="The original from the phone's camera works best (MP4, MOV or WebM). It is timed on this device; the video is sent only when you save the run.">
            <input id={`${id}-file`} type="file" accept="video/mp4,video/quicktime,video/webm,.mov,.mp4,.webm" className="input py-2" onChange={(e) => void pick(e.target.files?.[0])} data-testid="run-clock-file" />
          </Field>
        </div>
      )}

      {step === "reading" && (
        <div className="grid gap-2" role="status" aria-live="polite">
          <p className="font-semibold">Reading every frame of {fileName || "the video"}…</p>
          <progress className="w-full" max={1} value={progress || undefined} aria-label="Reading the video" />
          <p className="text-[15px] text-muted">It plays once, silently, so no frame is skipped. A 20-second run takes about 20 seconds.</p>
        </div>
      )}

      {src && step !== "pick" && step !== "reading" && (
        <div className="grid gap-3">
          {(step === "start" || step === "finish" || bIndex >= 0) && (
            <div className="rounded-[12px] border border-line bg-side px-4 py-3">
              <h2 className="mb-1 text-[18px]">{STEP_TEXT[step as keyof typeof STEP_TEXT].title}</h2>
              <p className="text-[15px]">{STEP_TEXT[step as keyof typeof STEP_TEXT].how}</p>
            </div>
          )}
          <div className="relative w-full overflow-hidden rounded-[12px] bg-ink" style={{ aspectRatio: String(aspect) }}>
            <video ref={viewer} src={src} muted playsInline preload="auto" className="absolute inset-0 h-full w-full" onLoadedData={() => { const v = viewer.current; const f = frames[i]; if (v && f) v.currentTime = f.t + INTO_FRAME_S; }}
              onLoadedMetadata={(e) => { if (!Number.isFinite(e.currentTarget.duration)) e.currentTarget.currentTime = 1e7; }} />
            {step !== "timing" && step !== "barrels" && <ClockOverlay read={read} step={step} i={i} aspect={aspect} start={start} finish={finish} barrels={barrels} bIndex={bIndex} result={result} onTap={tap} />}
          </div>
          {step !== "timing" && step !== "barrels" && <FrameBar id={id} i={i} count={frameCount} atS={tAt(i)} setI={setI} />}
          {(step === "start" || step === "finish" || bIndex >= 0) && (
            <div className="flex flex-wrap gap-2">
              {step === "finish" && <Button type="button" variant="ghost" onClick={() => setStep("start")}>Back</Button>}
              {(step === "start" || (splitsOn && (step === "finish" || step === "b1" || step === "b2"))) && (
                <Button type="button" variant="primary" disabled={!canNext} onClick={() => { setStep(nextStep[step] ?? step); if (step === "start") nextFinishFrame(); }}>
                  {step === "start" ? "Next: the finish" : step === "finish" ? "Next: barrels (optional)" : "Next barrel"}
                </Button>
              )}
              {bIndex >= 0 && <Button type="button" variant={step === "b3" ? "primary" : "secondary"} onClick={() => void timeIt()} data-testid="run-clock-time">{step === "b3" ? "Time the run" : "Skip the rest and time it"}</Button>}
              {step === "finish" && <Button type="button" variant={splitsOn ? "secondary" : "primary"} disabled={!canNext} onClick={() => void timeIt()} data-testid="run-clock-time-now">{splitsOn ? "Time it now (no barrels)" : "Time the run"}</Button>}
            </div>
          )}
        </div>
      )}

      {(step === "timing" || step === "barrels") && (
        <div className="grid gap-2" role="status" aria-live="polite">
          <p className="font-semibold">{step === "barrels" ? "Finding the horse going in and out of each barrel, frame by frame…" : "Following the camera and the horse, frame by frame…"}</p>
          <progress className="w-full" max={1} value={progress} />
        </div>
      )}

      {step === "done" && result && (
        <RunClockResult id={id} result={result} ok={Boolean(ok)} totalS={totalS} totalPm={totalPm} bTimes={splitsOn ? bTimes : []} splitsS={splitsS} frameCount={frameCount}
          minFps={rules.minFps} setI={setI} setStep={setStep} timeAnother={() => { if (onDone) onDone(null); else { setStep("pick"); setSrc(null); setResult(null); } }}>
          {saved && video && (
            <SaveRunForm id={id} userId={userId} angleOf={angleOf} video={video} timing={saved} details={details} change={change} {...setup}
              onSaved={(logId) => { if (onDone) onDone(logId); else router.push(`/video/${logId}`); }} />
          )}
        </RunClockResult>
      )}
      <p className={cx("text-[14px] text-muted", step === "pick" ? "" : "hidden")}>
        What it does: reads every frame, follows the camera as it pans and zooms, finds the horse, and times the nose across your timer line, between two real frames (no made-up in-between frames). Checked against official times on two real runs: within 0.04 s.
      </p>
    </div>
  );
}
