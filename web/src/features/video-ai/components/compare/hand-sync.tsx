"use client";
import { Button } from "@core/ui/button";
import type { Anchors } from "../../domain/compare";

const MS = 1000;
type Props = { id: string; anchors: Anchors; durations: Anchors; stepMs: number; onChange: (side: "a" | "b", ms: number) => void };

/** Picks the matching moment in each video. */
export function HandSync({ id, anchors, durations, stepMs, onChange }: Props) {
  return (
    <div className="grid gap-3 rounded-[12px] border border-line bg-side p-3">
      <p className="text-[15px]">Move each video to the same moment, such as the horse reaching the first turn. Then press play.</p>
      {([["a", "First run"], ["b", "Second run"]] as const).map(([side, name]) => (
        <div key={side} className="grid gap-1">
          <label htmlFor={`${id}-${side}`} className="font-semibold">{name}: {(anchors[side] / MS).toFixed(2)} seconds into the video</label>
          <input id={`${id}-${side}`} type="range" min={0} max={Math.round(durations[side])} value={Math.round(anchors[side])} onChange={(e) => onChange(side, Number(e.target.value))} className="min-h-11 w-full" />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" aria-label={`${name}: back one frame`} onClick={() => onChange(side, anchors[side] - stepMs)}>Back one frame</Button>
            <Button size="sm" aria-label={`${name}: forward one frame`} onClick={() => onChange(side, anchors[side] + stepMs)}>Forward one frame</Button>
          </div>
        </div>
      ))}
    </div>
  );
}
