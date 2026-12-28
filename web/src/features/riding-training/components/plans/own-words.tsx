"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { Field, Select, TextInput } from "@/components/care/fields";
import { MAX_ITEM_MINUTES } from "../../config/limits";
import type { PlanItem } from "../../domain/plan-items";
import { WEEKDAYS } from "../../domain/weekdays";

const USUAL_MINUTES = "20";

/** Something that isn't on a list, typed by the member. */
export function OwnWords({ add }: { add: (item: PlanItem) => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [day, setDay] = useState(0);
  const [minutes, setMinutes] = useState(USUAL_MINUTES);
  const put = () => {
    if (!text.trim()) return;
    add({ day, exercise: text.trim(), minutes: Math.max(0, Math.min(MAX_ITEM_MINUTES, Math.round(Number(minutes) || 0))) });
    setText("");
  };
  return (
    <div role="group" aria-label="Write your own" className="grid gap-3 rounded-[14px] border border-line bg-card p-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
      <Field label="Or write your own" htmlFor={`${id}-text`}>
        <TextInput id={`${id}-text`} value={text} maxLength={120} autoComplete="off" onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); put(); } }} />
      </Field>
      <Field label="Day" htmlFor={`${id}-day`}>
        <Select id={`${id}-day`} value={day} onChange={(e) => setDay(Number(e.target.value))}>
          {WEEKDAYS.map((w, d) => <option key={w} value={d}>{w}</option>)}
        </Select>
      </Field>
      <Field label="Minutes" htmlFor={`${id}-min`}>
        <TextInput id={`${id}-min`} type="number" min={0} max={MAX_ITEM_MINUTES} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
      </Field>
      <Button type="button" variant="secondary" icon="plus" onClick={put}>Add it</Button>
    </div>
  );
}
