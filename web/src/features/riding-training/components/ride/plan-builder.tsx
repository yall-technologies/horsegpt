"use client";
import { useActionState, useId, useState, useSyncExternalStore } from "react";
import type { FormResult } from "../../data/action-shared";
import { addPlanAction } from "../../actions/add-plan";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { HorseOptions } from "@/components/horses/horse-options";
import { EXERCISES, EXERCISE_BY_KEY, GROUP_LABEL, WEEKDAYS, type ExerciseGroup } from "../../config/ride-exercises";
import { MAX_ITEM_MINUTES, PLAN_WEEK_CHOICES } from "../../config/limits";


type Item = { day: number; exercise: string; minutes: number };
const GROUPS = Object.keys(GROUP_LABEL) as ExerciseGroup[];

function ExerciseOptions() {
  return (
    <>
      {GROUPS.map((g) => (
        <optgroup key={g} label={GROUP_LABEL[g]}>
          {EXERCISES.filter((e) => e.group === g).map((e) => <option key={e.key} value={e.key}>{e.title}{e.minutes ? ` (${e.minutes} min)` : ""}</option>)}
        </optgroup>
      ))}
    </>
  );
}

// Build a weekly plan: pick exercises for each day. Works without JavaScript too (one exercise a day).
export function PlanBuilder({ horses, today }: { horses: { id: string; name: string }[]; today: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    try { return await addPlanAction(prev, fd); } catch (e) {
      if (e && typeof e === "object" && "digest" in e) throw e; // redirect to the new plan
      return { ok: false, message: "No signal. Nothing was saved: try again." };
    }
  }, null);
  const [items, setItems] = useState<Item[]>([]);
  const js = useSyncExternalStore(() => () => {}, () => true, () => false);
  const id = useId();
  const add = (day: number, key: string) => {
    const ex = EXERCISE_BY_KEY.get(key);
    if (ex) setItems((xs) => [...xs, { day, exercise: key, minutes: ex.minutes }]);
  };
  return (
    <form action={action} className="grid gap-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Plan name" htmlFor={`${id}-title`} hint="For example: Spring tune-up, or Getting Dash fit.">
          <TextInput id={`${id}-title`} name="title" required maxLength={120} aria-describedby={`${id}-title-hint`} autoComplete="off" />
        </Field>
        <Field label="Horse" htmlFor={`${id}-horse`}>
          <Select id={`${id}-horse`} name="horse" defaultValue={horses[0]?.id ?? ""}>
            <HorseOptions horses={horses} />
            <option value="">No horse</option>
          </Select>
        </Field>
        <Field label="Starts" htmlFor={`${id}-start`}>
          <TextInput id={`${id}-start`} name="start" type="date" defaultValue={today} required />
        </Field>
        <Field label="How many weeks" htmlFor={`${id}-weeks`}>
          <Select id={`${id}-weeks`} name="weeks" defaultValue="4">
            {PLAN_WEEK_CHOICES.map(({ weeks: n }) => <option key={n} value={n}>{n} {n === 1 ? "week" : "weeks"}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Goal (optional)" htmlFor={`${id}-goal`}>
        <TextInput id={`${id}-goal`} name="goal" maxLength={300} autoComplete="off" />
      </Field>
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-[17px] font-bold">Each week</legend>
        <p className="text-[15px] text-muted">Pick exercises for the days you ride. Leave a day empty for a day off.</p>
        <div className="grid gap-3 md:grid-cols-2">
          {WEEKDAYS.map((day, d) => {
            const mine = items.map((it, i) => ({ it, i })).filter((x) => x.it.day === d);
            return (
              <div key={day} className="grid gap-2 rounded-[14px] border border-line bg-side p-3">
                <p className="font-semibold">{day}</p>
                {mine.length > 0 && (
                  <ul className="grid gap-2" aria-label={`${day} exercises`}>
                    {mine.map(({ it, i }) => (
                      <li key={i} className="flex flex-wrap items-center gap-2 rounded-[12px] border border-line bg-card p-2">
                        <span className="min-w-0 flex-1 font-semibold long-text">{EXERCISE_BY_KEY.get(it.exercise)?.title}</span>
                        <label className="flex items-center gap-1 text-[15px]">
                          <span className="sr-only">Minutes for {EXERCISE_BY_KEY.get(it.exercise)?.title} on {day}</span>
                          <input type="number" min={0} max={300} value={it.minutes} className="input min-h-11 w-20 px-2"
                            onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, minutes: Math.max(0, Math.min(MAX_ITEM_MINUTES, Number(e.target.value) || 0)) } : x)))} />
                          min
                        </label>
                        <button type="button" className="btn btn-secondary min-h-11 px-3" onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}
                          aria-label={`Remove ${EXERCISE_BY_KEY.get(it.exercise)?.title} from ${day}`}><Icon name="close" /></button>
                      </li>
                    ))}
                  </ul>
                )}
                <label className="sr-only" htmlFor={`${id}-d${d}`}>Add an exercise on {day}</label>
                <select id={`${id}-d${d}`} name={js ? undefined : `day${d}`} value="" className="input min-h-12 appearance-auto pr-3"
                  onChange={(e) => { add(d, e.target.value); e.target.value = ""; }}>
                  <option value="">{js ? `Add an exercise on ${day}…` : "Day off"}</option>
                  <ExerciseOptions />
                </select>
              </div>
            );
          })}
        </div>
      </fieldset>
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : "Save plan"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
