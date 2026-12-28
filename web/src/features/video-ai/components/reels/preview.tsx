"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useHydrated } from "@core/ui/use-hydrated";
import { addSpot, blurAt, clipRange, coverCrop, SHAPES, toSource, type Point } from "../../domain/reel";
import { BlurControls } from "./blur-controls";
import { drawRun } from "./draw-frame";
import type { ReelLook, ReelRun, RunEdit } from "./types";

const MS = 1000;
const STEP_MS = 33;
type Props = { run: ReelRun; look: ReelLook; edit: RunEdit; onEdit: (e: RunEdit) => void };

/** One still picture of the clip at a chosen moment, where the crop and the face blur are set. */
export function Preview({ run, look, edit, onEdit }: Props) {
  const id = useId();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const hydrated = useHydrated();
  const range = clipRange(run.startMs, run.finishMs);
  const [at, setAt] = useState(range.fromMs);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);
  const end = range.toMs === null ? duration : Math.min(range.toMs, duration);
  const { width, height } = SHAPES[look.shape];
  const spot = blurAt(edit.spots, at);

  useEffect(() => {
    const v = video.current, ctx = canvas.current?.getContext("2d");
    if (!v || !ctx) return;
    const paint = () => drawRun(ctx, v, run, look, edit);
    paint();
    v.addEventListener("seeked", paint);
    v.addEventListener("loadeddata", paint);
    return () => { v.removeEventListener("seeked", paint); v.removeEventListener("loadeddata", paint); };
  }, [run, look, edit]);

  function go(ms: number) {
    setAt(ms);
    if (video.current) video.current.currentTime = ms / MS;
  }
  const place = (p: Point) => onEdit({ ...edit, spots: addSpot(edit.spots, { atMs: at, ...p }) });

  function tap(e: React.MouseEvent<HTMLCanvasElement>) {
    const v = video.current;
    if (!v?.videoWidth) return;
    const r = e.currentTarget.getBoundingClientRect();
    const crop = coverCrop(v.videoWidth, v.videoHeight, width, height, edit.position);
    place(toSource({ x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }, crop, v.videoWidth, v.videoHeight));
  }

  return (
    <div className="grid gap-3">
      {failed && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">This video didn&apos;t load. Check your signal and reload the page.</p>}
      <video ref={video} crossOrigin="anonymous" src={hydrated ? run.url : undefined} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1}
        className="pointer-events-none absolute h-px w-px opacity-0"
        onLoadedMetadata={(e) => { setDuration(e.currentTarget.duration * MS); e.currentTarget.currentTime = at / MS; }} onError={() => setFailed(true)} />
      <canvas ref={canvas} width={width} height={height} onClick={tap} role="img" aria-label="Picture from the clip. Tap a face to blur it."
        className="mx-auto w-full max-w-[360px] cursor-crosshair touch-manipulation rounded-[12px] bg-ink" />
      {!duration && !failed && <p role="status" className="text-muted">Loading the video…</p>}
      <label htmlFor={`${id}-at`} className="font-semibold">Moment: {((at - range.fromMs) / MS).toFixed(2)} seconds into this part</label>
      <input id={`${id}-at`} type="range" min={Math.round(range.fromMs)} max={Math.round(Math.max(range.fromMs, end))} step={STEP_MS} value={at} disabled={!duration}
        onChange={(e) => go(Number(e.target.value))} className="min-h-11 w-full" />
      <label htmlFor={`${id}-pos`} className="font-semibold">Slide the picture left or right</label>
      <input id={`${id}-pos`} type="range" min={0} max={100} value={Math.round(edit.position * 100)} onChange={(e) => onEdit({ ...edit, position: Number(e.target.value) / 100 })} className="min-h-11 w-full" />
      <BlurControls edit={edit} spot={spot} ready={duration > 0} onEdit={onEdit} onPlace={place} />
    </div>
  );
}
