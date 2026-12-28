"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { PLAN_WEEK_CHOICES } from "../../config/limits";
import type { BuilderTemplate } from "./options";

export type PlanHead = { title: string; subject: "horse" | "rider"; weeks: number; about: string };

/** Who the plan is for, its name, dates and goal, and a template to start from. */
export function PlanFields({ head, change, pick, templates, horses, today }: {
  head: PlanHead; change: (h: Partial<PlanHead>) => void; pick: (key: string) => void;
  templates: BuilderTemplate[]; horses: { id: string; name: string }[]; today: string;
}) {
  const id = useId();
  const weeks = [...new Set([...PLAN_WEEK_CHOICES.map((c) => c.weeks as number), head.weeks])].sort((a, b) => a - b);
  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Who is it for?</legend>
        <div className="flex flex-wrap gap-2">
          {([["horse", "A horse"], ["rider", "Me"]] as const).map(([v, label]) => (
            <label key={v} className="flex min-h-12 items-center gap-2 rounded-[12px] border border-line bg-card px-4 font-semibold">
              <input type="radio" name="subject" value={v} checked={head.subject === v} onChange={() => change({ subject: v })} className="h-5 w-5" />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 md:grid-cols-2">
        {templates.length > 0 && (
          <Field label="Start from a template (optional)" htmlFor={`${id}-template`} hint={head.about || "Fills in the week. You can change anything after."}>
            <Select id={`${id}-template`} defaultValue="" onChange={(e) => pick(e.target.value)} aria-describedby={`${id}-template-hint`}>
              <option value="">No template</option>
              {templates.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Plan name" htmlFor={`${id}-title`} hint="For example: Spring tune-up.">
          <TextInput id={`${id}-title`} name="title" required maxLength={120} value={head.title} onChange={(e) => change({ title: e.target.value })} aria-describedby={`${id}-title-hint`} autoComplete="off" />
        </Field>
        {head.subject === "horse" && (
          <Field label="Horse" htmlFor={`${id}-horse`}>
            <Select id={`${id}-horse`} name="horse" defaultValue={horses[0]?.id ?? ""}>
              <HorseOptions horses={horses} />
              <option value="">No horse</option>
            </Select>
          </Field>
        )}
        <Field label="Starts" htmlFor={`${id}-start`}>
          <TextInput id={`${id}-start`} name="start" type="date" defaultValue={today} required />
        </Field>
        <Field label="How many weeks" htmlFor={`${id}-weeks`}>
          <Select id={`${id}-weeks`} name="weeks" value={head.weeks} onChange={(e) => change({ weeks: Number(e.target.value) })}>
            {weeks.map((n) => <option key={n} value={n}>{n} {n === 1 ? "week" : "weeks"}</option>)}
          </Select>
        </Field>
      </div>
      <Field label="Goal (optional)" htmlFor={`${id}-goal`}>
        <TextInput id={`${id}-goal`} name="goal" maxLength={300} autoComplete="off" />
      </Field>
    </>
  );
}
