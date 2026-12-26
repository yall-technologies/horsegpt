"use client";
import type { MouseEvent } from "react";
import { cx } from "@core/ui/cx";
import type { BodySpot } from "../domain/lists";
import { HorseDrawing } from "./horse-drawing";

const FULL = 100;

/** Pick where on the horse: tap the drawing or the name. The names alone do the whole job for a keyboard or a screen reader. */
export function BodyPicker({ spots, picked, onChange, name }: { spots: BodySpot[]; picked: string[]; onChange: (keys: string[]) => void; name: string }) {
  const toggle = (key: string) => onChange(picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key]);
  const nearest = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * FULL, y = ((e.clientY - box.top) / box.height) * FULL;
    const best = [...spots].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    if (best) toggle(best.key);
  };
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 font-semibold">Where on the body</legend>
      <div onClick={nearest} className="cursor-pointer rounded-[12px] border border-line bg-side p-2" aria-hidden="true">
        <BodyDrawing spots={spots} marks={new Map(picked.map((k) => [k, 1]))} />
      </div>
      <div className="flex flex-wrap gap-2">
        {spots.map((s) => (
          <label key={s.key} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-3 text-[16px] has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
            <input type="checkbox" name={name} value={s.key} checked={picked.includes(s.key)} onChange={() => toggle(s.key)} className="h-5 w-5 accent-[#095751]" />{s.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The horse with a dot on each spot that has something. The number is how many records name it. */
export function BodyDrawing({ spots, marks }: { spots: BodySpot[]; marks: Map<string, number> }) {
  return (
    <div className="relative mx-auto w-full max-w-[460px]">
      <HorseDrawing />
      {spots.map((s) => {
        const n = marks.get(s.key) ?? 0;
        return (
          <span key={s.key} style={{ left: `${s.x}%`, top: `${s.y}%` }}
            className={cx("num absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[13px] font-bold", n ? "h-6 w-6 border-2 border-card bg-error text-white" : "h-2 w-2 bg-muted/50")}>
            {n > 1 ? n : ""}
          </span>
        );
      })}
    </div>
  );
}
