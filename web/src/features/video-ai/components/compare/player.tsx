"use client";
import { useId, useMemo, useRef, useState } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { useHydrated } from "@core/ui/use-hydrated";
import { formatMs } from "@/lib/tools/runs";
import { gaps, gapsSoFar, runClockMs, SYNC_LEAD_MS, syncChoices, timeline, type Anchors } from "../../domain/compare";
import type { RunDetail } from "../../domain/run-types";
import { spotName } from "../../domain/scorecard";
import { GapReadout } from "./gap-readout";
import { HandSync } from "./hand-sync";
import { runLabel } from "./label";
import { SyncChoice } from "./sync-choice";
import { useSyncPlay } from "./use-sync-play";
import { WIDE } from "../../domain/units";

const MS = 1000;
const DEFAULT_FPS = 30;
const HALF = 50;
type Props = { a: RunDetail; b: RunDetail; aUrl: string; bUrl: string; speeds: number[]; turnWord: string };

export function ComparePlayer({ a, b, aUrl, bUrl, speeds, turnWord }: Props) {
  const id = useId();
  const va = useRef<HTMLVideoElement>(null);
  const vb = useRef<HTMLVideoElement>(null);
  const hydrated = useHydrated(); // the videos load only once this screen can hear them
  const choices = useMemo(() => (a.pattern === b.pattern ? syncChoices(a, b) : syncChoices({ ...a, marks: [] }, { ...b, marks: [] })), [a, b]);
  const [mode, setMode] = useState(choices[0]?.spot ?? "hand");
  const [hand, setHand] = useState<Anchors>({ a: a.start_ms ?? 0, b: b.start_ms ?? 0 });
  const [dur, setDur] = useState({ a: 0, b: 0 });
  const [shape, setShape] = useState({ a: WIDE, b: WIDE });
  const [failed, setFailed] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [ghost, setGhost] = useState(false);
  const [opacity, setOpacity] = useState(HALF);
  const [mirror, setMirror] = useState(false);
  const picked = choices.find((c) => c.spot === mode);
  const anchors = useMemo(() => (picked ? { a: picked.aMs, b: picked.bMs } : hand), [picked, hand]);
  const sync = useSyncPlay(va, vb, anchors, dur, speed);
  const ready = dur.a > 0 && dur.b > 0;
  const range = timeline(anchors, dur.a, dur.b);
  const clock = runClockMs(sync.t, anchors.a, a.start_ms);
  const clockText = `${clock < 0 ? "−" : ""}${formatMs(Math.abs(clock))}`;
  const all = a.pattern === b.pattern ? gaps(a, b, anchors) : [];
  const step = MS / (a.fps || DEFAULT_FPS);

  function loaded(side: "a" | "b", v: HTMLVideoElement) {
    if (!Number.isFinite(v.duration) || !v.duration) { setFailed(true); return; }
    setDur((d) => ({ ...d, [side]: v.duration * MS }));
    if (v.videoWidth && v.videoHeight) setShape((s) => ({ ...s, [side]: v.videoWidth / v.videoHeight }));
    v.playbackRate = speed;
    v.currentTime = anchors[side] / MS;
  }
  function choose(next: string) {
    sync.pause();
    setMode(next);
    const found = choices.find((c) => c.spot === next);
    if (found) sync.seek(-SYNC_LEAD_MS, { a: found.aMs, b: found.bMs });
    else { setHand(anchors); sync.seek(0, anchors); }
  }
  function setSide(side: "a" | "b", ms: number) {
    sync.pause();
    const next = { ...hand, [side]: Math.min(dur[side], Math.max(0, ms)) };
    setHand(next);
    sync.seek(0, next);
  }

  const video = (side: "a" | "b", ref: typeof va, url: string, run: RunDetail, name: string) => (
    <figure className={cx("grid content-start gap-1", ghost && side === "b" && "absolute inset-x-0 top-0")} style={ghost && side === "b" ? { opacity: opacity / 100 } : undefined}>
      <video ref={ref} src={hydrated ? url : undefined} muted playsInline preload="auto" aria-label={`${name}: ${runLabel(run)}`}
        onLoadedMetadata={(e) => loaded(side, e.currentTarget)} onError={() => setFailed(true)}
        className={cx("w-full rounded-[12px] object-contain", ghost && side === "b" ? "" : "bg-ink", ghost && side === "b" && mirror && "-scale-x-100")}
        style={{ aspectRatio: String(ghost ? shape.a : shape[side]) }} />
      {!(ghost && side === "b") && <figcaption className="long-text text-[14px] text-muted">{name}: {runLabel(run)}</figcaption>}
    </figure>
  );

  return (
    <div className="grid gap-4">
      {(failed || sync.error) && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{failed ? "A video didn't load. Check your signal and reload the page." : sync.error}</p>}
      <div role="group" aria-label="Layout" className="flex flex-wrap gap-2">
        <Button size="sm" variant={ghost ? "secondary" : "primary"} aria-pressed={!ghost} onClick={() => setGhost(false)}>Side by side</Button>
        <Button size="sm" variant={ghost ? "primary" : "secondary"} aria-pressed={ghost} onClick={() => setGhost(true)}>One over the other</Button>
      </div>
      <div className={ghost ? "relative mx-auto w-full max-w-[720px]" : "grid gap-3 sm:grid-cols-2"}>
        {video("a", va, aUrl, a, "First run")}
        {video("b", vb, bUrl, b, "Second run")}
      </div>
      {ghost && (
        <div className="flex flex-wrap items-center gap-4">
          <label htmlFor={`${id}-see`} className="flex min-h-11 flex-1 basis-60 items-center gap-2">See-through
            <input id={`${id}-see`} type="range" min={0} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="min-h-11 flex-1" />
          </label>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} className="h-5 w-5" />Mirror the second run</label>
        </div>
      )}
      {!ready && !failed && <p role="status" className="text-muted">Loading the videos…</p>}
      <div className="grid gap-2">
        <label htmlFor={`${id}-scrub`} className="font-semibold">Run time {clockText}</label>
        <input id={`${id}-scrub`} type="range" min={Math.round(range.from)} max={Math.round(range.to)} value={Math.round(sync.t)} disabled={!ready}
          aria-valuetext={clockText} onChange={(e) => { sync.pause(); sync.seek(Number(e.target.value)); }} className="min-h-11 w-full" />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="primary" disabled={!ready} onClick={() => (sync.playing ? sync.pause() : sync.play())}>{sync.playing ? "Pause" : "Play"}</Button>
          <Button size="sm" disabled={!ready} onClick={() => { sync.pause(); sync.seek(sync.t - step); }}>Back one frame</Button>
          <Button size="sm" disabled={!ready} onClick={() => { sync.pause(); sync.seek(sync.t + step); }}>Forward one frame</Button>
          <div role="group" aria-label="Speed" className="flex flex-wrap gap-2">
            {speeds.map((s) => <Button key={s} size="sm" variant={s === speed ? "primary" : "secondary"} aria-pressed={s === speed} onClick={() => setSpeed(s)}>{s}×</Button>)}
          </div>
        </div>
      </div>
      <SyncChoice id={`${id}-sync`} value={mode} choices={choices.map((c) => ({ spot: c.spot, name: spotName(c.spot, turnWord) }))} onChange={choose} />
      {mode === "hand" && <HandSync id={`${id}-hand`} anchors={hand} durations={dur} stepMs={step} onChange={setSide} />}
      <GapReadout gaps={gapsSoFar(all, sync.t)} turnWord={turnWord} possible={all.length > 0} />
    </div>
  );
}
