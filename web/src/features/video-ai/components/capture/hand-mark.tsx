"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { formatMs } from "@/lib/tools/runs";
import { frameStepS, handTiming } from "../../domain/capture";
import type { Part } from "./clip-review";
import { SaveRunForm } from "./save-run-form";
import { useClipPlayer } from "./use-clip-player";
import { useRunDetails, type FormSetup, type PatternChoice } from "./use-run-details";

type Props = FormSetup & { id: string; userId: string; video: { file: File; ref: string }; fps: number | null; part: Part | null; initial: PatternChoice; onSaved: (logId: string) => void };

/** The member picks the start and finish on the video, one picture at a time. */
export function HandMark({ id, userId, video, fps, part, initial, onSaved, ...setup }: Props) {
  const { attach, events, seconds, seek } = useClipPlayer(video.file, part?.from ?? 0);
  const { details, change } = useRunDetails(setup, initial);
  const [at, setAt] = useState(part?.from ?? 0);
  const [start, setStart] = useState<number | null>(null);
  const [finish, setFinish] = useState<number | null>(null);
  const length = seconds ?? 0;
  const step = frameStepS(fps);
  const go = (s: number) => { const next = Math.max(0, Math.min(length, s)); setAt(next); seek(next); };
  const timing = start !== null && finish !== null ? handTiming(start, finish, fps) : null;
  return (
    <div className="grid gap-4">
      <p>Move to the moment the horse&apos;s nose reaches the timer line and mark the start. Do the same when it comes home and mark the finish.</p>
      <video ref={attach} {...events} muted playsInline preload="auto" className="max-h-[60vh] w-full rounded-[12px] bg-ink" aria-label="Your video" />
      <label htmlFor={`${id}-at`} className="text-[15px]">At {at.toFixed(2)} seconds in the video</label>
      <input id={`${id}-at`} type="range" className="min-h-11 w-full" min={0} max={length} step={step} value={at} onChange={(e) => go(Number(e.target.value))} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => go(at - 1)}>Back 1 second</Button>
        <Button size="sm" onClick={() => go(at - step)}>Back 1 frame</Button>
        <Button size="sm" onClick={() => go(at + step)}>Forward 1 frame</Button>
        <Button size="sm" onClick={() => go(at + 1)}>Forward 1 second</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={start === null ? "primary" : "secondary"} onClick={() => setStart(at)}>Mark the start here</Button>
        <Button variant={start !== null && finish === null ? "primary" : "secondary"} onClick={() => setFinish(at)}>Mark the finish here</Button>
      </div>
      <p aria-live="polite">
        Start: {start === null ? "not marked" : `${start.toFixed(2)} s`}. Finish: {finish === null ? "not marked" : `${finish.toFixed(2)} s`}.
      </p>
      {start !== null && finish !== null && !timing && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">The finish has to come after the start.</p>}
      {timing && (
        <>
          <p className="text-[24px] font-bold">{formatMs(timing.video_ms ?? 0)} s <span className="text-[16px] font-semibold text-muted">from the video, marked by hand. It is an estimate.</span></p>
          <SaveRunForm id={id} userId={userId} angleOf={null} video={video} timing={timing} details={details} change={change} onSaved={onSaved} {...setup} />
        </>
      )}
    </div>
  );
}
