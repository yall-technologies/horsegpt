"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { logCareAction } from "../actions/log-care";
import type { CareList } from "../domain/types";
import { careStepWords } from "./animal-lines";
import { CareOne } from "./care-one";
import { CareMore } from "./care-more";
import { StockForm } from "./stock-form";
import { TargetFields, type Target } from "./target-fields";

/** Logs shots, worming and other care: one kind, or every step of a saved list. */
export function CareForm({ target, today, kinds, saved, offline }: { target: Target; today: string; kinds: string[]; saved: CareList[]; offline: boolean }) {
  const id = useId();
  const [picked, setPicked] = useState(""), [saves, setSaves] = useState(0);
  const list = saved.find((l) => l.id === picked);
  return (
    <StockForm action={logCareAction} submit="Save care" icon="check" keepAs={offline ? "care" : undefined} onDone={() => { setPicked(""); setSaves(saves + 1); }}>
      <TargetFields target={target} />
      {saved.length > 0 && (
        <Field label="Care list" htmlFor={`${id}-list`}>
          <Select id={`${id}-list`} value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="">One kind of care</option>
            {saved.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Day given" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
      {list ? (
        <div className="grid gap-1 rounded-[12px] border border-line bg-card px-3 py-2">
          <input type="hidden" name="steps" value={JSON.stringify(list.steps)} />
          <p className="font-semibold">This saves each of these:</p>
          <ol className="grid list-decimal gap-1 pl-6">{list.steps.map((s, i) => <li key={`${s.kind}-${i}`} className="long-text">{careStepWords(s)}</li>)}</ol>
        </div>
      ) : <CareOne key={saves} kinds={kinds} />}
      <CareMore key={`more-${saves}`} />
    </StockForm>
  );
}
