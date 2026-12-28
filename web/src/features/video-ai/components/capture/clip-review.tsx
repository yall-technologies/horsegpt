"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { useClipPlayer } from "./use-clip-player";

export type Part = { from: number; to: number };
type Props = { id: string; file: File; recorded: boolean; maxSeconds: number; onTime: (part: Part | null) => void; onHand: (part: Part | null) => void };
const STEP_S = 0.1;

function keepCopy(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Watch a video, choose the part the run is in, and pick how to time it. The whole file is kept. */
export function ClipReview({ id, file, recorded, maxSeconds, onTime, onHand }: Props) {
  const { attach, events, seconds, seek } = useClipPlayer(file);
  const [chosen, setChosen] = useState<Part | null>(null);
  const [broken, setBroken] = useState(false);
  const length = seconds ?? 0;
  const part = chosen ?? { from: 0, to: length };
  const tooLong = maxSeconds > 0 && length > maxSeconds + 1;
  const move = (next: Part, at: number) => { setChosen(next); seek(at); };
  return (
    <div className="grid gap-3">
      <video ref={attach} {...events} controls playsInline preload="auto" className="max-h-[60vh] w-full rounded-[12px] bg-ink" onError={() => setBroken(true)} aria-label="Your video" />
      {broken && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">This video couldn&apos;t be opened here. Try the original from your phone&apos;s camera.</p>}
      {length > 0 && (
        <fieldset className="grid gap-2">
          <legend className="font-semibold">The part with the run</legend>
          <label htmlFor={`${id}-from`} className="text-[15px]">The part starts at {part.from.toFixed(1)} seconds</label>
          <input id={`${id}-from`} type="range" className="min-h-11 w-full" min={0} max={length} step={STEP_S} value={part.from}
            onChange={(e) => { const from = Math.min(Number(e.target.value), part.to); move({ from, to: part.to }, from); }} />
          <label htmlFor={`${id}-to`} className="text-[15px]">The part ends at {part.to.toFixed(1)} seconds</label>
          <input id={`${id}-to`} type="range" className="min-h-11 w-full" min={0} max={length} step={STEP_S} value={part.to}
            onChange={(e) => { const to = Math.max(Number(e.target.value), part.from); move({ from: part.from, to }, to); }} />
          <p className="text-[14px] text-muted">This only says where timing starts. Your whole video is kept.</p>
        </fieldset>
      )}
      {tooLong && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">That video is longer than {maxSeconds} seconds. Trim it on your phone and add it again.</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={broken || tooLong} onClick={() => onTime(chosen)}>Time this run</Button>
        <Button disabled={broken || tooLong} onClick={() => onHand(chosen)}>Mark start and finish by hand</Button>
        {recorded && <Button variant="ghost" onClick={() => keepCopy(file)}>Keep a copy on this phone</Button>}
      </div>
    </div>
  );
}
