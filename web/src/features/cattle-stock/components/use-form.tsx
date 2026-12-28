"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { longDate } from "@/lib/care-dates";
import { logUseAction } from "../actions/log-use";
import { TEXT, WIDE } from "../config/limits";
import { StockForm } from "./stock-form";
import { TargetFields, type Target } from "./target-fields";

const ELSEWHERE = "elsewhere";

/** Logs runs or a day of use, at an event or not. */
export function UseForm({ target, today, events, offline }: { target: Target; today: string; events: { id: string; name: string; starts_on: string }[]; offline: boolean }) {
  const id = useId();
  const [event, setEvent] = useState("");
  return (
    <StockForm action={logUseAction} submit="Log use" icon="plus" keepAs={offline ? "use" : undefined} onDone={() => setEvent("")}>
      <TargetFields target={target} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_8rem_2fr]">
        <Field label="Day" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
        <Field label="Runs" htmlFor={`${id}-runs`}><TextInput id={`${id}-runs`} name="runs" type="number" min={1} max={WIDE.runs} required defaultValue={1} inputMode="numeric" /></Field>
        <Field label="What (optional)" htmlFor={`${id}-what`} className="col-span-2 md:col-span-1"><TextInput id={`${id}-what`} name="what" maxLength={TEXT.name} placeholder="Practice, jackpot, sorting" autoComplete="off" /></Field>
      </div>
      <Field label="Event (optional)" htmlFor={`${id}-event`}>
        <Select id={`${id}-event`} name="event" value={event} onChange={(e) => setEvent(e.target.value)}>
          <option value="">No event</option>
          {events.map((e) => <option key={e.id} value={e.id}>{`${e.name}, ${longDate(e.starts_on)}`}</option>)}
          <option value={ELSEWHERE}>Somewhere else</option>
        </Select>
      </Field>
      {event === ELSEWHERE && <Field label="Where was it?" htmlFor={`${id}-where`}><TextInput id={`${id}-where`} name="event_name" maxLength={TEXT.title} autoComplete="off" /></Field>}
    </StockForm>
  );
}
