"use client";
import { useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { REPEAT_CHOICES, WEEKDAYS, choiceOf } from "../../domain/repeat-plan";
import type { StartValues } from "./start-values";

const DAY_LETTERS = 3;
const EVERY_LIMIT = 520;
const AFTER_LIMIT = 3650;
const COUNT_LIMIT = 1000;

/** Day, time and end. The time decides which alerts make sense, so the form is told when it changes. */
export function DayFields({ v, id, onTime }: { v: StartValues; id: string; onTime: (t: string) => void }) {
  const [end, setEnd] = useState(Boolean(v.endDate || v.endTime));
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" required defaultValue={v.date} /></Field>
        <Field label="Time (optional)" htmlFor={`${id}-time`}><TextInput id={`${id}-time`} name="time" type="time" defaultValue={v.time} onChange={(e) => onTime(e.target.value)} /></Field>
      </div>
      {end ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ends on (if another day)" htmlFor={`${id}-end-date`}><TextInput id={`${id}-end-date`} name="end_date" type="date" defaultValue={v.endDate} /></Field>
          <Field label="Ends at" htmlFor={`${id}-end-time`}><TextInput id={`${id}-end-time`} name="end_time" type="time" defaultValue={v.endTime} /></Field>
        </div>
      ) : <div><Button size="sm" variant="ghost" icon="plus" onClick={() => setEnd(true)}>Add when it ends</Button></div>}
    </div>
  );
}

export function RepeatFields({ v, id }: { v: StartValues; id: string }) {
  const [choice, setChoice] = useState(choiceOf(v.repeat));
  const [days, setDays] = useState<number[]>(v.repeat.byday);
  const [ends, setEnds] = useState(v.repeat.count ? "count" : v.repeat.until ? "until" : "never");
  const unit = REPEAT_CHOICES.find((c) => c.value === choice)?.unit ?? "";
  const plan = choice !== "none" && choice !== "after_done";
  const flip = (d: number) => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
  return (
    <div className="grid gap-4">
      <Field label="Repeats" htmlFor={`${id}-repeat`}>
        <Select id={`${id}-repeat`} name="repeat" value={choice} onChange={(e) => setChoice(e.target.value as typeof choice)}>
          {REPEAT_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </Select>
      </Field>
      {choice !== "none" && (
        <Field label={choice === "after_done" ? "How many days after it's done" : `Every how many ${unit}`} htmlFor={`${id}-every`} hint={choice === "after_done" ? "When you mark it done, the next one goes on the calendar by itself." : undefined}>
          <TextInput id={`${id}-every`} name="every" type="number" inputMode="numeric" min={1} max={choice === "after_done" ? AFTER_LIMIT : EVERY_LIMIT} required defaultValue={v.repeat.afterDoneDays ?? v.repeat.interval} className="max-w-[140px]" />
        </Field>
      )}
      {choice === "weekly" && (
        <fieldset>
          <legend className="mb-1.5 font-semibold">On which days</legend>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {WEEKDAYS.map((name, d) => {
              const on = days.includes(d);
              return (
                <button key={name} type="button" aria-pressed={on} aria-label={name} onClick={() => flip(d)}
                  className={cx("min-h-12 rounded-[12px] border-[1.5px] font-semibold", on ? "border-teal bg-teal text-white" : "border-line bg-card text-ink")}>{name.slice(0, DAY_LETTERS)}</button>
              );
            })}
          </div>
          <p className="hint mt-1.5">Pick none to keep the same day of the week.</p>
          {days.map((d) => <input key={d} type="hidden" name="byday" value={d} />)}
        </fieldset>
      )}
      {plan && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Stops" htmlFor={`${id}-ends`}>
            <Select id={`${id}-ends`} name="ends" value={ends} onChange={(e) => setEnds(e.target.value)}><option value="never">Never</option><option value="until">After a day</option><option value="count">After so many times</option></Select>
          </Field>
          {ends === "until" && <Field label="Last day" htmlFor={`${id}-until`}><TextInput id={`${id}-until`} name="until" type="date" required defaultValue={v.repeat.until ?? ""} /></Field>}
          {ends === "count" && <Field label="How many times" htmlFor={`${id}-count`}><TextInput id={`${id}-count`} name="count" type="number" inputMode="numeric" min={1} max={COUNT_LIMIT} required defaultValue={v.repeat.count ?? ""} /></Field>}
        </div>
      )}
    </div>
  );
}
