"use client";
import { useId } from "react";
import { Select, TextInput } from "@/components/care/fields";
import { MAX_ITEM_MINUTES } from "../../config/limits";
import { GAIT_CHOICES } from "../../domain/sessions";
import type { GaitName } from "../../domain/ride-lists";

export type DraftStep = { gait: GaitName; minutes: string };

/** One step of a session being built: gait, minutes, move up or down, remove. */
export function StepRow({ n, step, last, change, move, remove }: {
  n: number; step: DraftStep; last: boolean; change: (s: DraftStep) => void; move: (by: -1 | 1) => void; remove: () => void;
}) {
  const id = useId();
  return (
    <li className="flex flex-wrap items-end gap-2 rounded-[12px] border border-line bg-side p-2">
      <span className="w-full font-semibold">Step {n}</span>
      <label className="grid min-w-0 flex-1 basis-32 gap-1 text-[15px]" htmlFor={`${id}-gait`}>Gait
        <Select id={`${id}-gait`} value={step.gait} onChange={(e) => change({ ...step, gait: e.target.value as GaitName })}>
          {GAIT_CHOICES.map(([k, words]) => <option key={k} value={k}>{words}</option>)}
        </Select>
      </label>
      <label className="grid w-24 gap-1 text-[15px]" htmlFor={`${id}-min`}>Minutes
        <TextInput id={`${id}-min`} type="number" min={1} max={MAX_ITEM_MINUTES} required value={step.minutes} onChange={(e) => change({ ...step, minutes: e.target.value })} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary min-h-12" disabled={n === 1} onClick={() => move(-1)} aria-label={`Move step ${n} up`}>Up</button>
        <button type="button" className="btn btn-secondary min-h-12" disabled={last} onClick={() => move(1)} aria-label={`Move step ${n} down`}>Down</button>
        <button type="button" className="btn btn-secondary min-h-12" onClick={remove} aria-label={`Remove step ${n}`}>Remove</button>
      </div>
    </li>
  );
}
