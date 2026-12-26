"use client";
import { useId } from "react";
import { Button } from "@core/ui";
import { ARENA_LETTERS, DAYS, GAITS, clampSpot, type Row } from "../domain/program";

const EXERCISE_MAX = 120;
const NOTE_MAX = 200;
const SPEED_MAX = 40;
const MINUTES_MAX = 999;

/** One line of a program while it is being written. */
export function ProgramLine({ row, n, count, routine, picked, onChange, onPick, onMove, onRemove }: {
  row: Row; n: number; count: number; routine: boolean; picked: boolean;
  onChange: (part: Partial<Row>) => void; onPick: () => void; onMove: (by: number) => void; onRemove: () => void;
}) {
  const id = useId();
  const spot = (axis: "x" | "y", v: string) => {
    if (v === "") return onChange({ x: null, y: null });
    const at = clampSpot(Number(v));
    onChange(axis === "x" ? { x: at, y: row.y ?? 0 } : { y: at, x: row.x ?? 0 });
  };
  return (
    <fieldset className="grid min-w-0 gap-3 rounded-[12px] border border-line p-3" onFocus={onPick}>
      <legend className="px-1 font-semibold">Line {n}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label htmlFor={`${id}-d`}>Day</label>
          <select id={`${id}-d`} className="input" value={row.day} onChange={(e) => onChange({ day: Number(e.target.value) })}>
            {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select></div>
        <div className="field"><label htmlFor={`${id}-m`}>Minutes</label>
          <input id={`${id}-m`} type="number" inputMode="numeric" min={1} max={MINUTES_MAX} required className="input" value={row.minutes} onChange={(e) => onChange({ minutes: e.target.value })} /></div>
      </div>
      <div className="field"><label htmlFor={`${id}-e`}>What to do</label>
        <input id={`${id}-e`} required maxLength={EXERCISE_MAX} className="input" value={row.exercise} onChange={(e) => onChange({ exercise: e.target.value })} /></div>
      <div className="field"><label htmlFor={`${id}-n`}>Note (optional)</label>
        <input id={`${id}-n`} maxLength={NOTE_MAX} className="input" value={row.note} onChange={(e) => onChange({ note: e.target.value })} /></div>
      {routine && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="field"><label htmlFor={`${id}-g`}>Gait</label>
            <select id={`${id}-g`} className="input" value={row.gait} onChange={(e) => onChange({ gait: e.target.value })}>
              <option value="">Not set</option>{GAITS.map((g) => <option key={g} value={g}>{g}</option>)}
            </select></div>
          <div className="field"><label htmlFor={`${id}-s`}>Speed</label>
            <input id={`${id}-s`} maxLength={SPEED_MAX} className="input" value={row.speed} onChange={(e) => onChange({ speed: e.target.value })} /></div>
          <div className="field"><label htmlFor={`${id}-l`}>Arena letter</label>
            <select id={`${id}-l`} className="input" value={row.letter} onChange={(e) => onChange({ letter: e.target.value })}>
              <option value="">Not set</option>{ARENA_LETTERS.map((l) => <option key={l} value={l}>{l}</option>)}
            </select></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="field"><label htmlFor={`${id}-x`}>Across</label>
              <input id={`${id}-x`} type="number" inputMode="numeric" min={0} max={100} className="input" value={row.x ?? ""} onChange={(e) => spot("x", e.target.value)} /></div>
            <div className="field"><label htmlFor={`${id}-y`}>Down</label>
              <input id={`${id}-y`} type="number" inputMode="numeric" min={0} max={100} className="input" value={row.y ?? ""} onChange={(e) => spot("y", e.target.value)} /></div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {routine && <Button size="sm" aria-pressed={picked} onClick={onPick}>{picked ? "Placing on drawing" : "Place on drawing"}</Button>}
        {n > 1 && <Button size="sm" onClick={() => onMove(-1)} aria-label={`Move line ${n} up`}>Up</Button>}
        {n < count && <Button size="sm" onClick={() => onMove(1)} aria-label={`Move line ${n} down`}>Down</Button>}
        {count > 1 && <Button size="sm" variant="ghost" onClick={onRemove} aria-label={`Remove line ${n}`}>Remove</Button>}
      </div>
    </fieldset>
  );
}
