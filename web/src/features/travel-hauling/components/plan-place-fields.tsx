"use client";
import { useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { US_STATES } from "@/lib/travel/states";
import { Button } from "@core/ui";
import type { PlanInitial } from "./plan-initial";

const MAX_STATE_ROWS = 8;
const PLACE_MAX = 200;
const stateOptions = US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>);

/** The state they leave from, the states they drive into, and where they're headed. */
export function PlanPlaceFields({ initial }: { initial: PlanInitial }) {
  const [count, setCount] = useState(Math.max(1, initial.toStates?.length ?? 0));
  return (
    <>
      <Field label="Leaving from (state)" htmlFor="from">
        <Select id="from" name="from" defaultValue={initial.fromState ?? ""}><option value="">Pick a state</option>{stateOptions}</Select>
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Going to (states you&rsquo;ll drive into)</legend>
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="field">
            <label htmlFor={`to-${i}`} className="sr-only">{`State ${i + 1}`}</label>
            <Select id={`to-${i}`} name="to" defaultValue={initial.toStates?.[i] ?? ""}><option value="">{i === 0 ? "Pick a state" : "Pick another state"}</option>{stateOptions}</Select>
          </div>
        ))}
        {count < MAX_STATE_ROWS && <Button variant="ghost" size="sm" icon="plus" className="justify-self-start" onClick={() => setCount((n) => n + 1)}>Add another state</Button>}
      </fieldset>
      <Field label="Where you're going (optional)" htmlFor="destination" hint="The show, ranch or town.">
        <TextInput id="destination" name="destination" maxLength={PLACE_MAX} aria-describedby="destination-hint" defaultValue={initial.destination ?? ""} />
      </Field>
    </>
  );
}
