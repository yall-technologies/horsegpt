"use client";
import { useId } from "react";
import { Button } from "@core/ui/button";
import type { Point } from "../../domain/reel";
import type { RunEdit } from "./types";

const MIDDLE = { x: 0.5, y: 0.5 };
const SIZE_MIN = 3, SIZE_MAX = 20;
type Props = { edit: RunEdit; spot: Point | null; ready: boolean; onEdit: (e: RunEdit) => void; onPlace: (p: Point) => void };

/** The face blur, also usable with a keyboard. */
export function BlurControls({ edit, spot, ready, onEdit, onPlace }: Props) {
  const id = useId();
  const slider = (name: string, label: string, value: number, min: number, max: number, set: (n: number) => void) => (
    <label htmlFor={`${id}-${name}`} className="grid gap-1">{label}
      <input id={`${id}-${name}`} type="range" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} className="min-h-11 w-full" />
    </label>
  );
  return (
    <fieldset className="grid gap-2 rounded-[12px] border border-line bg-side p-3">
      <legend className="font-semibold">Blur a face</legend>
      <p className="text-[15px]">Tap the face on the picture, move to another moment and tap it again. The blur moves in a straight line between your taps. Before the first tap and after the last one it stays where you put it. One face in each run. Look through the whole part before you share.</p>
      <p aria-live="polite" className="text-[15px] text-muted">{edit.spots.length ? `${edit.spots.length} ${edit.spots.length === 1 ? "tap" : "taps"} set.` : "No blur in this run."}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!ready} onClick={() => onPlace(spot ?? MIDDLE)}>Set the blur at this moment</Button>
        <Button size="sm" variant="ghost" disabled={!edit.spots.length} onClick={() => onEdit({ ...edit, spots: [] })}>Remove the blur</Button>
      </div>
      {spot && (
        <>
          {slider("x", "Blur left or right", Math.round(spot.x * 100), 0, 100, (n) => onPlace({ x: n / 100, y: spot.y }))}
          {slider("y", "Blur up or down", Math.round(spot.y * 100), 0, 100, (n) => onPlace({ x: spot.x, y: n / 100 }))}
          {slider("size", "Blur size", Math.round(edit.blurSize * 100), SIZE_MIN, SIZE_MAX, (n) => onEdit({ ...edit, blurSize: n / 100 }))}
        </>
      )}
    </fieldset>
  );
}
