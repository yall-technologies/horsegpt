"use client";
import type { Dispatch, SetStateAction } from "react";
import { Button } from "@core/ui/button";
import { TIME_DECIMALS } from "../../domain/units";

const JUMP = 10;
type Props = { id: string; i: number; count: number; atS: number; setI: Dispatch<SetStateAction<number>> };

/** The slider and buttons that move through the frames of a video. */
export function FrameBar({ id, i, count, atS, setI }: Props) {
  const move = (by: number) => setI((k) => Math.max(0, Math.min(count - 1, k + by)));
  return (
    <div className="grid gap-2">
      <label htmlFor={`${id}-scrub`} className="text-[15px]">
        Frame {i + 1} of {count} · {atS.toFixed(TIME_DECIMALS)} s in the video
      </label>
      <input id={`${id}-scrub`} type="range" min={0} max={Math.max(0, count - 1)} value={i} onChange={(e) => setI(Number(e.target.value))} className="min-h-11 w-full" data-testid="run-clock-scrub" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => move(-JUMP)}>−10</Button>
        <Button size="sm" onClick={() => move(-1)} aria-label="Back one frame">− 1 frame</Button>
        <Button size="sm" onClick={() => move(1)} aria-label="Forward one frame">+ 1 frame</Button>
        <Button size="sm" onClick={() => move(JUMP)}>+10</Button>
      </div>
    </div>
  );
}
