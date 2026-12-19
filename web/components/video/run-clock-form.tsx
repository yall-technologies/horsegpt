"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { saveRunAction } from "@/app/(app)/tools/actions";
import { useToolAction } from "@/components/tools/use-tool-action";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { formatMs } from "@/lib/tools/runs";
import {
  carry, dropRepeats, frontPoint, lineCrossing, newTrack, trackStep,
  type Crossing, type Frame, type Pt, type Track,
} from "@/lib/vision/run-clock";
import { canReadFrames, readFrames } from "./read-frames";
import { barrelGates, type BarrelResult } from "./barrel-detect";
import { videoProblem } from "./media";

import { need } from "@core/data/need";
// Time a barrel run from the video itself. Every real frame is read on this phone or laptop (nothing is
// uploaded), the member marks the timer line near the start and near the finish (two taps each) and, if they
// want splits, taps each barrel. The clock starts and stops when the horse's nose crosses the line, placed
// between two real frames by straight-line math. See lib/vision/run-clock.ts for the method.

type Step = "pick" | "reading" | "start" | "finish" | "b1" | "b2" | "b3" | "timing" | "barrels" | "done";
type NPt = { x: number; y: number }; // 0..1 across and down the picture
type LineM = { frame: number; pts: NPt[] };
type BarM = { frame: number; p: NPt } | null;
type Result = { start: Crossing & { dir?: Pt }; finish: Crossing & { dir?: Pt }; barrels: (BarrelResult | null)[]; fps: number; skipped: number };

const BARRELS = ["b1", "b2", "b3"] as const;
// Barrel splits: entrance and exit of each barrel = the horse's front edge crossing the barrel's upright line,
// found by a horse detector in the browser (components/video/barrel-detect.ts). Rebuilt Dec 16 after the old
// "closest to the barrel" turn time was 1-2 s off the hand-timed Castle Rock key.
const SPLITS_ON = true;
const STEP_TEXT: Record<"start" | "finish" | "b1" | "b2" | "b3", { title: string; how: string }> = {
  start: {
    title: "Mark the timer line at the start",
    how: "Move to the moment the horse reaches the timer line going in. Tap the timer eye (or the flag judge) at the far side, at the height of the horse's nose. Then tap a second spot on the same line nearer to you. Can't see one? Tap the spot on the far wall straight across from where the camera is, at the camera's height: the line always points there.",
  },
  finish: {
    title: "Mark the timer line at the finish",
    how: "Move to the moment the horse comes home across the line, and tap the same two spots again (the camera has moved, so the line has too).",
  },
  b1: { title: "Barrel 1 (optional)", how: "Move to the first turn and tap the middle of barrel 1. Or skip the barrels and just get the run time." },
  b2: { title: "Barrel 2 (optional)", how: "Move to the second turn and tap the middle of barrel 2." },
  b3: { title: "Barrel 3 (optional)", how: "Move to the third turn and tap the middle of barrel 3." },
};

export function RunClockForm({ horses, today }: { horses: { id: string; name: string }[]; today: string }) {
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
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saveResult, saveAction, saving] = useToolAction(saveRunAction, (r) => setSavedId(r.id ?? "saved"));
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
    setError(null); setResult(null); setStart(null); setFinish(null); setBarrels([null, null, null]); setSavedId(null);
    if (!file) return;
    const problem = videoProblem(file);
    if (problem) { setError(problem); return; }
    if (!canReadFrames()) { setError("This browser can't read a video frame by frame. Use Chrome, Safari or Edge from the last two years."); return; }
    const url = URL.createObjectURL(file);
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
    if (barrels.some(Boolean) && src) {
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
          <Field label="Video of the run" htmlFor={`${id}-file`} hint="The original from the phone's camera works best (MP4 or MOV). It stays on this device: nothing is uploaded to time it.">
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
              {(step === "start" || (SPLITS_ON && (step === "finish" || step === "b1" || step === "b2"))) && (
                <Button type="button" variant="primary" disabled={!canNext} onClick={() => { setStep(nextStep[step] ?? step); if (step === "start") setI(Math.min(frameCount - 1, Math.round(frameCount * 0.9))); }}>
                  {step === "start" ? "Next: the finish" : step === "finish" ? "Next: barrels (optional)" : "Next barrel"}
                </Button>
              )}
              {bIndex >= 0 && <Button type="button" variant={step === "b3" ? "primary" : "secondary"} onClick={() => void timeIt()} data-testid="run-clock-time">{step === "b3" ? "Time the run" : "Skip the rest and time it"}</Button>}
              {step === "finish" && <Button type="button" variant={SPLITS_ON ? "secondary" : "primary"} disabled={!canNext} onClick={() => void timeIt()} data-testid="run-clock-time-now">{SPLITS_ON ? "Time it now (no barrels)" : "Time the run"}</Button>}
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
        <section aria-labelledby={`${id}-res`} className="grid gap-4 rounded-[16px] border border-line bg-card p-4">
          <h2 id={`${id}-res`} className="text-[19px]">Run time from the video</h2>
          {ok ? (
            <p className="text-[32px] font-bold leading-tight" data-testid="run-clock-total">
              {totalS!.toFixed(3)} s <span className="text-[18px] font-semibold text-muted">± {totalPm!.toFixed(3)} s</span>
            </p>
          ) : (
            <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">
              {!result.start.found ? `Start: ${result.start.note}` : !result.finish.found ? `Finish: ${result.finish.note}` : "The finish came before the start. Check the two line marks."} Move to a frame where the horse is near the line and mark it again.
            </p>
          )}
          <ul className="grid gap-1 text-[15px]">
            <li>
              <button type="button" className="underline" onClick={() => setI(result.start.frameBefore)}>Start</button>: nose crossed the line at {result.start.found ? `${result.start.t.toFixed(3)} s in the video (± ${result.start.plusMinus.toFixed(3)} s)` : "not found"}
            </li>
            <li>
              <button type="button" className="underline" onClick={() => setI(result.finish.frameBefore)}>Finish</button>: nose crossed the line at {result.finish.found ? `${result.finish.t.toFixed(3)} s in the video (± ${result.finish.plusMinus.toFixed(3)} s)` : "not found"}
            </li>
            {bTimes.map((b, k) => b && (
              <li key={k}>
                <button type="button" className="underline" onClick={() => setI(b.frame)}>Barrel {k + 1}</button>:{" "}
                {b.found && b.entrance && b.exit
                  ? <span data-testid={`run-clock-barrel-${k + 1}`}>in at {b.entrance.t.toFixed(3)} s, out at {b.exit.t.toFixed(3)} s (turn {b.t.toFixed(3)} s ± {b.plusMinus.toFixed(3)} s)</span>
                  : <span>not found{b.note ? ` (${b.note})` : ""}</span>}
              </li>
            ))}
          </ul>
          {splitsS && (
            <p className="text-[15px]" data-testid="run-clock-splits">
              Splits (to the middle of each barrel, entrance to exit): {splitsS.map((v, k) => `${["Barrel 1", "Barrel 2", "Barrel 3", "Home"][k]} ${v.toFixed(2)}`).join(" · ")}
            </p>
          )}
          <p className="text-[14px] text-muted">
            How: {frameCount} real frames ({result.fps.toFixed(2)} per second){result.skipped ? `, ${result.skipped} skipped by this device while reading (the ± is wider there)` : ""}. Tap Start or Finish to see the frame: the yellow line is your timer line, carried with the camera; the blue ring is the nose it found; near a barrel the red line is the line through the barrel that the horse goes in and out across. The ± is the frame-to-frame math only; if your line marks are off, both ends shift the same way, so the run time changes much less than each end.
          </p>
          {ok && (
            <form action={saveAction} className="grid gap-3 sm:grid-cols-3">
              <input type="hidden" name="source" value="video" />
              <input type="hidden" name="pattern" value="barrels" />
              <input type="hidden" name="ms" value={Math.round(totalS! * 1000)} />
              <input type="hidden" name="splits" value={splitsS ? splitsS.map((v) => Math.round(v * 1000)).join(",") : ""} />
              <input type="hidden" name="notes" value={`Timed from the video, frame by frame: ${totalS!.toFixed(3)} s ± ${totalPm!.toFixed(3)} s (start ${result.start.t.toFixed(3)} s, finish ${result.finish.t.toFixed(3)} s in ${fileName}).${splitsS ? ` Barrels in/out: ${bTimes.map((b, k) => (b?.entrance && b.exit ? `B${k + 1} ${b.entrance.t.toFixed(3)}/${b.exit.t.toFixed(3)}` : "")).filter(Boolean).join(", ")}.` : ""}`} />
              <Field label="Horse" htmlFor={`${id}-horse`}>
                <Select id={`${id}-horse`} name="horse" value={horse} onChange={(e) => setHorse(e.target.value)}>
                  <option value="">No horse</option>
                  {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </Select>
              </Field>
              <Field label="Date of the run" htmlFor={`${id}-date`}>
                <TextInput id={`${id}-date`} name="date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
              </Field>
              <div className="flex items-end">
                <Button type="submit" variant="primary" disabled={saving || Boolean(savedId)} className="w-full">{savedId ? "Saved" : saving ? "Saving…" : "Save to run log"}</Button>
              </div>
              <div className="sm:col-span-3"><FormNote result={saveResult} /></div>
              {savedId && <p className="sm:col-span-3 text-[15px]">See it in your <Link href="/tools/runs">run log</Link>.</p>}
            </form>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setStep("start")}>Change the marks</Button>
            <Button type="button" variant="ghost" onClick={() => { setStep("pick"); setSrc(null); setResult(null); }}>Time another video</Button>
          </div>
        </section>
      )}
      <p className={cx("text-[14px] text-muted", step === "pick" ? "" : "hidden")}>
        What it does: reads every frame, follows the camera as it pans and zooms, finds the horse, and times the nose across your timer line, between two real frames (no made-up in-between frames). Checked against official times on two real runs at Castle Rock: within 0.04 s.
      </p>
    </div>
  );
}
