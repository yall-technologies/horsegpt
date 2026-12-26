"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Field } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { carry, dropRepeats, frontPoint, lineCrossing, newTrack, trackStep, type Frame, type Pt, type Track } from "../domain/run-clock";
import { canReadFrames, readFrames } from "./read-frames";
import { barrelGates, type BarrelResult } from "./barrel-detect";
import { videoProblem } from "./media";
import { BARRELS, SPLITS_ON, STEP_TEXT, type BarM, type LineM, type NPt, type Result, type Step } from "./run-clock-core";
import { RunClockResult } from "./run-clock-result";
import { sendRun } from "./send-run";
import { marksFrom } from "../domain/run-clock-save";
import type { Audience } from "../domain/run-types";
import { need } from "@core/data/need";

const MS = 1000;
// Time a barrel run from the video itself. Every real frame is read on this phone or laptop (nothing is
// sent to time it), the member marks the timer line near the start and near the finish (two taps each) and, if they
// want splits, taps each barrel. The clock starts and stops when the horse's nose crosses the line, placed
// between two real frames by straight-line math. See domain/run-clock.ts for the method.


type Props = { horses: { id: string; name: string }[]; today: string; audience: Audience; canShare: boolean; findBarrels: boolean };

export function RunClockForm({ horses, today, audience: firstAudience, canShare, findBarrels }: Props) {
  const router = useRouter();
  const id = useId();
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
  const [horse, setHorse] = useState(horses[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [audience, setAudience] = useState<Audience>(canShare ? firstAudience : "only_me");
  const [sent, setSent] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const picked = useRef<{ file: File; ref: string } | null>(null);
  const splitsOn = SPLITS_ON && findBarrels;
  const data = useRef<{ frames: Frame[]; w: number; h: number; skipped: number; tr: Track | null }>({ frames: [], w: 0, h: 0, skipped: 0, tr: null });
  const viewer = useRef<HTMLVideoElement>(null);
  const [aspect, setAspect] = useState(16 / 9);

  useEffect(() => () => { if (src) URL.revokeObjectURL(src); }, [src]);

  // show frame i in the viewer
  useEffect(() => {
    const v = viewer.current, f = data.current.frames[i];
    if (!v || !f) return;
    if (Math.abs(v.currentTime - f.t) > 0.0005) v.currentTime = f.t + 0.001;
  }, [i, step]);

  async function pick(file: File | undefined) {
    setError(null); setResult(null); setStart(null); setFinish(null); setBarrels([null, null, null]); setSaveError(null);
    if (!file) return;
    const problem = videoProblem(file);
    if (problem) { setError(problem); return; }
    if (!canReadFrames()) { setError("This browser can't read a video frame by frame. Use Chrome, Safari or Edge from the last two years."); return; }
    const url = URL.createObjectURL(file);
    picked.current = { file, ref: crypto.randomUUID() };
    setSrc(url); setFileName(file.name); setStep("reading"); setProgress(0);
    try {
      const r = await readFrames(url, setProgress);
      const frames = dropRepeats(r.frames);
      if (frames.length < 20) throw new Error("That video is too short to time a run.");
      data.current = { frames, w: r.w, h: r.h, skipped: r.skipped, tr: null };
      setAspect(r.w / r.h);
      setFrameCount(frames.length);
      setI(Math.min(frames.length - 1, Math.round(frames.length * 0.08)));
      setStep("start");
    } catch (e) {
      setError((e as Error).message);
      setStep("pick");
    }
  }

  const frames = data.current.frames;
  const tAt = (k: number) => frames[k]?.t ?? 0;
  const lineFor = step === "start" ? start : step === "finish" ? finish : null;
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
    const d = data.current;
    if (!start || start.pts.length < 2 || !finish || finish.pts.length < 2) return;
    setStep("timing"); setProgress(0); setError(null);
    const tr = newTrack();
    for (let k = 1; k < d.frames.length; k++) {
      trackStep(tr, d.frames, k, d.w, d.h);
      if (k % 15 === 0) { setProgress(k / d.frames.length); await new Promise((r) => setTimeout(r, 0)); }
    }
    d.tr = tr;
    const px = (p: NPt): Pt => ({ x: p.x * d.w, y: p.y * d.h });
    const s = lineCrossing(d.frames, tr, d.w, { frame: start.frame, a: px(need(start.pts[0], "start.pts[0]")), b: px(need(start.pts[1], "start.pts[1]")) });
    const f = lineCrossing(d.frames, tr, d.w, { frame: finish.frame, a: px(need(finish.pts[0], "finish.pts[0]")), b: px(need(finish.pts[1], "finish.pts[1]")) });
    let bs: (BarrelResult | null)[] = [null, null, null];
    if (findBarrels && barrels.some(Boolean) && src) {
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
  const allBarrels = ok && bTimes.length === 3 && bTimes.every((b) => b?.found) && bTimes.every((b, k) => b!.t > (k ? bTimes[k - 1]!.t : result!.start.t)) && bTimes[2]!.t < result!.finish.t;
  const splitsS = allBarrels ? [result!.start.t, ...bTimes.map((b) => b!.t), result!.finish.t].slice(1).map((v, k, arr) => v - (k ? (arr[k - 1] ?? 0) : result!.start.t)) : null;

  async function save() {
    const run = picked.current;
    if (!run || !result || !ok) return;
    setSaveError(null); setSent(0);
    try {
      const at = (s: number) => Math.round(s * MS);
      const logId = await sendRun(run.file, {
        animal: horse || null, audience, run_on: date, pattern: "barrels", size: "standard", fps: result.fps ? Math.round(result.fps * MS) / MS : null, start_ms: at(result.start.t), finish_ms: at(result.finish.t),
        video_ms: at(result.finish.t) - at(result.start.t), plus_minus_ms: Math.max(1, at(totalPm ?? 0)), splits: splitsS?.map(at) ?? null, marks: marksFrom(result),
      }, run.ref, setSent);
      router.push(`/video/${logId}`);
    } catch (e) {
      setSaveError((e as Error).message);
      setSent(null);
    }
  }

  // What to draw on the frame being shown: the line marks (or, once timed, the line carried to this frame) and the nose.
  function overlay() {
    const d = data.current;
    const items: React.ReactNode[] = [];
    const W = 1000, H = 1000 / aspect;
    const dot = (p: NPt, key: string, color: string) => <circle key={key} cx={p.x * W} cy={p.y * H} r={10} fill="none" stroke={color} strokeWidth={4} />;
    const line = (a: NPt, b: NPt, key: string, color: string) => {
      const dx = b.x - a.x, dy = b.y - a.y;
      return <line key={key} x1={(a.x - dx * 4) * W} y1={(a.y - dy * 4) * H} x2={(b.x + dx * 4) * W} y2={(b.y + dy * 4) * H} stroke={color} strokeWidth={3} strokeDasharray="14 8" />;
    };
    if (step === "done" && d.tr && result) {
      for (const [m, key] of [[start, "s"], [finish, "f"]] as const) {
        if (!m || m.pts.length < 2) continue;
        const lo = Math.min(m.frame, i), hi = Math.max(m.frame, i);
        if (Math.abs(tAt(i) - tAt(m.frame)) > 2.5) continue; // only near where it was marked
        const A = carry(d.tr.motions, m.frame, { x: need(m.pts[0], "m.pts[0]").x * d.w, y: need(m.pts[0], "m.pts[0]").y * d.h }, lo, hi).get(i)!;
        const B = carry(d.tr.motions, m.frame, { x: need(m.pts[1], "m.pts[1]").x * d.w, y: need(m.pts[1], "m.pts[1]").y * d.h }, lo, hi).get(i)!;
        items.push(line({ x: A.x / d.w, y: A.y / d.h }, { x: B.x / d.w, y: B.y / d.h }, key, "#f5c542"));
        const c = key === "s" ? result.start : result.finish;
        const blob = d.tr.blobs[i];
        if (blob && c.dir && Math.abs(tAt(i) - c.t) < 0.5) {
          const n = frontPoint(blob, d.w, c.dir);
          items.push(dot({ x: n.x / d.w, y: n.y / d.h }, key + "n", "#3ad6ff"));
        }
      }
      barrels.forEach((b, k) => {
        const r = result.barrels[k];
        if (!b || !r || !r.found || !d.tr) return;
        if (tAt(i) < r.entrance!.t - 0.7 || tAt(i) > r.exit!.t + 0.7) return; // only around the turn
        const lo = Math.min(b.frame, i), hi = Math.max(b.frame, i);
        const P = carry(d.tr.motions, b.frame, { x: b.p.x * d.w, y: b.p.y * d.h }, lo, hi).get(i);
        if (P) items.push(<line key={"bl" + k} x1={(P.x / d.w) * W} y1={0} x2={(P.x / d.w) * W} y2={H} stroke="#ff6b6b" strokeWidth={3} strokeDasharray="14 8" />);
      });
    } else if (lineFor) {
      if (lineFor.frame === i) {
        lineFor.pts.forEach((p, k) => items.push(dot(p, "p" + k, "#f5c542")));
        if (lineFor.pts.length === 2) items.push(line(need(lineFor.pts[0], "lineFor.pts[0]"), need(lineFor.pts[1], "lineFor.pts[1]"), "l", "#f5c542"));
      }
    } else if (bIndex >= 0) {
      const b = barrels[bIndex];
      if (b && b.frame === i) items.push(dot(b.p, "b", "#ff6b6b"));
    }
    return <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full touch-manipulation" onClick={tap} role="img" aria-label="Video frame: tap to mark">{items}</svg>;
  }

  const canNext = step === "start" ? start?.pts.length === 2 : step === "finish" ? finish?.pts.length === 2 : true;
  const nextStep: Record<string, Step> = { start: "finish", finish: "b1", b1: "b2", b2: "b3" };

  return (
    <div className="grid gap-5">
      {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}

      {step === "pick" && (
        <div className="grid gap-4">
          <Field label="Video of the run" htmlFor={`${id}-file`} hint="The original from the phone's camera works best (MP4 or MOV). It is timed on this device; the video is sent only when you save the run.">
            <input id={`${id}-file`} type="file" accept="video/mp4,video/quicktime,.mov,.mp4" className="input py-2" onChange={(e) => void pick(e.target.files?.[0])} data-testid="run-clock-file" />
          </Field>
        </div>
      )}

      {step === "reading" && (
        <div className="grid gap-2" role="status" aria-live="polite">
          <p className="font-semibold">Reading every frame of {fileName || "the video"}…</p>
          <progress className="w-full" max={1} value={progress} />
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
            <video ref={viewer} src={src} muted playsInline preload="auto" className="absolute inset-0 h-full w-full" onLoadedData={() => { const v = viewer.current; const f = frames[i]; if (v && f) v.currentTime = f.t + 0.001; }} />
            {step !== "timing" && step !== "barrels" && overlay()}
          </div>
          {step !== "timing" && step !== "barrels" && (
            <div className="grid gap-2">
              <label htmlFor={`${id}-scrub`} className="text-[15px]">
                Frame {i + 1} of {frameCount} · {tAt(i).toFixed(3)} s in the video
              </label>
              <input id={`${id}-scrub`} type="range" min={0} max={Math.max(0, frameCount - 1)} value={i} onChange={(e) => setI(Number(e.target.value))} className="w-full" data-testid="run-clock-scrub" />
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={() => setI((k) => Math.max(0, k - 10))}>−10</Button>
                <Button type="button" size="sm" onClick={() => setI((k) => Math.max(0, k - 1))} aria-label="Back one frame">− 1 frame</Button>
                <Button type="button" size="sm" onClick={() => setI((k) => Math.min(frameCount - 1, k + 1))} aria-label="Forward one frame">+ 1 frame</Button>
                <Button type="button" size="sm" onClick={() => setI((k) => Math.min(frameCount - 1, k + 10))}>+10</Button>
              </div>
            </div>
          )}
          {(step === "start" || step === "finish" || bIndex >= 0) && (
            <div className="flex flex-wrap gap-2">
              {step === "finish" && <Button type="button" variant="ghost" onClick={() => setStep("start")}>Back</Button>}
              {(step === "start" || (splitsOn && (step === "finish" || step === "b1" || step === "b2"))) && (
                <Button type="button" variant="primary" disabled={!canNext} onClick={() => { setStep(nextStep[step] ?? step); if (step === "start") setI(Math.min(frameCount - 1, Math.round(frameCount * 0.9))); }}>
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
        <RunClockResult id={id} result={result} ok={Boolean(ok)} totalS={totalS} totalPm={totalPm} bTimes={bTimes} splitsS={splitsS} frameCount={frameCount}
          today={today} horses={horses} horse={horse} setHorse={setHorse} date={date} setDate={setDate} audience={audience} setAudience={setAudience} canShare={canShare}
          save={() => void save()} sent={sent} saveError={saveError} setI={setI} setStep={setStep} timeAnother={() => { setStep("pick"); setSrc(null); setResult(null); }} />
      )}
      <p className={cx("text-[14px] text-muted", step === "pick" ? "" : "hidden")}>
        What it does: reads every frame, follows the camera as it pans and zooms, finds the horse, and times the nose across your timer line, between two real frames (no made-up in-between frames). Checked against official times on two real runs: within 0.04 s.
      </p>
    </div>
  );
}
