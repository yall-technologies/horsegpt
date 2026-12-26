"use client";
import { useId } from "react";
import { Icon } from "@core/ui/icons";
import { MAX_ITEM_MINUTES } from "../../config/limits";
import { exerciseValue, findExercise, itemTitle, type PlanItem } from "../../domain/plan-items";
import type { BuilderLists } from "./options";

/** One day of the week: what is on it, and a list to add from. */
export function DayCard({ day, name, items, lists, js, add, setMinutes, remove }: {
  day: number; name: string; items: { it: PlanItem; i: number }[]; lists: BuilderLists; js: boolean;
  add: (item: PlanItem) => void; setMinutes: (i: number, minutes: number) => void; remove: (i: number) => void;
}) {
  const id = useId();
  const pick = (value: string) => {
    if (!value) return;
    const session = lists.sessions.find((s) => s.key === value);
    add({ day, exercise: value, minutes: session?.minutes ?? findExercise(value, lists.exercises)?.detail.minutes ?? 0 });
  };
  return (
    <div className="grid content-start gap-2 rounded-[14px] border border-line bg-side p-3">
      <p className="font-semibold">{name}</p>
      {items.length > 0 && (
        <ul className="grid gap-2" aria-label={`${name} exercises`}>
          {items.map(({ it, i }) => {
            const title = itemTitle(it, lists.exercises, lists.sessions);
            return (
              <li key={i} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card p-2">
                <span className="min-w-0 flex-1 basis-32 font-semibold long-text">{title}</span>
                <label className="flex items-center gap-1 text-[15px]">
                  <span className="sr-only">Minutes for {title} on {name}</span>
                  <input type="number" min={0} max={MAX_ITEM_MINUTES} value={it.minutes} className="input min-h-12 w-20 px-2"
                    onChange={(e) => setMinutes(i, Math.max(0, Math.min(MAX_ITEM_MINUTES, Number(e.target.value) || 0)))} />
                  min
                </label>
                <button type="button" className="btn btn-secondary min-h-12 min-w-12 px-3" onClick={() => remove(i)} aria-label={`Remove ${title} from ${name}`}><Icon name="close" /></button>
              </li>
            );
          })}
        </ul>
      )}
      <label className="sr-only" htmlFor={id}>Add an exercise on {name}</label>
      <select id={id} name={js ? undefined : `day${day}`} value={js ? "" : undefined} className="input min-h-12 appearance-auto pr-3"
        onChange={js ? (e) => { pick(e.target.value); e.target.value = ""; } : undefined}>
        <option value="">{js ? `Add an exercise on ${name}…` : "Day off"}</option>
        {lists.groups.map((g) => {
          const rows = lists.exercises.filter((e) => e.detail.group === g.key);
          return rows.length > 0 && (
            <optgroup key={g.key} label={g.label}>
              {rows.map((e) => <option key={e.key} value={exerciseValue(e)}>{e.label}{e.detail.minutes ? ` (${e.detail.minutes} min)` : ""}</option>)}
            </optgroup>
          );
        })}
        {lists.sessions.length > 0 && (
          <optgroup label="Timed sessions">
            {lists.sessions.map((s) => <option key={s.key} value={s.key}>{s.label} ({s.minutes} min)</option>)}
          </optgroup>
        )}
      </select>
    </div>
  );
}
