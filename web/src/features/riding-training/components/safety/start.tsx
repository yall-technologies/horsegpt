"use client";
import { useRouter } from "next/navigation";
import { useActionState, useId, useState } from "react";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { Button } from "@core/ui/button";
import { safetyStartAction } from "../../actions/safety-start";
import type { FormResult } from "../../data/action-shared";
import { backChoices } from "../../domain/checkin-times";
import { NO_SIGNAL } from "./no-signal";

type Person = { user_id: string; display_name: string; why: string };

/** limits: Admin's. usualMin: the time picked to begin with. */
export function SafetyStart({ people, horses, maxPeople, maxHours, usualMin }: { people: Person[]; horses: { id: string; name: string }[]; maxPeople: number; maxHours: number; usualMin: number }) {
  const router = useRouter();
  const [result, action, pending] = useActionState<FormResult, FormData>(async (p, fd) => {
    let r: FormResult;
    try { r = await safetyStartAction(p, fd); } catch { r = NO_SIGNAL; }
    if (r?.ok) router.refresh();
    return r;
  }, null);
  const [picked, setPicked] = useState<string[]>([]);
  const [back, setBack] = useState(String(usualMin));
  const id = useId();
  return (
    <form action={action} className="grid gap-5">
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">When will you be back?</legend>
        <div className="flex flex-wrap gap-2">
          {backChoices(usualMin, maxHours).map(({ value: v, label }) => (
            <label key={label} className={`inline-flex min-h-12 cursor-pointer items-center rounded-[12px] border-[1.5px] px-4 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal ${back === v ? "border-teal bg-teal text-white" : "border-line bg-card text-ink"}`}>
              <input type="radio" name="in" value={v} checked={back === v} onChange={() => setBack(v)} className="sr-only" />{label}
            </label>
          ))}
        </div>
        {back === "" && (
          <Field label="Back by" htmlFor={`${id}-back`} className="max-w-xs">
            <TextInput id={`${id}-back`} name="back" type="time" required />
          </Field>
        )}
      </fieldset>
      {horses.length > 0 && (
        <Field label="Horse (optional)" htmlFor={`${id}-horse`} className="max-w-md">
          <Select id={`${id}-horse`} name="horse" defaultValue="">
            <option value="">Not saying</option>
            <HorseOptions horses={horses} />
          </Select>
        </Field>
      )}
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who should watch over you? <span className="font-normal text-muted">({picked.length} of up to {maxPeople} picked)</span></legend>
        <p className="text-[15px] text-muted">Under 18? Your linked parent is always told, even if you pick no one.</p>
        {people.length === 0 ? (
          <p className="text-muted">No one to pick yet. Find people with the search above, or follow members you ride with.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2" aria-label="People you can pick">
            {people.map((p) => {
              const on = picked.includes(p.user_id);
              return (
                <li key={p.user_id}>
                  <label className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border-[1.5px] p-3 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal ${on ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
                    <input type="checkbox" name="watcher" value={p.user_id} checked={on} className="h-5 w-5 accent-[#095751]"
                      disabled={!on && picked.length >= maxPeople}
                      onChange={(e) => setPicked((xs) => (e.target.checked ? [...xs, p.user_id] : xs.filter((x) => x !== p.user_id)))} />
                    <span className="grid"><span className="font-semibold long-text">{p.display_name}</span><span className="text-[14px] text-muted">{p.why}</span></span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
      <div><Button type="submit" variant="primary" icon="shield" disabled={pending}>{pending ? "Starting…" : "Start check-in"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
