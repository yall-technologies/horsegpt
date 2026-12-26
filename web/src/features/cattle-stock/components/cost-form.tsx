"use client";
import { useId, useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { logCostAction } from "../actions/log-cost";
import { TEXT } from "../config/limits";
import { StockForm } from "./stock-form";
import { TargetFields, type Target } from "./target-fields";
import { WordSelect } from "./word-select";

const AMOUNT_CHARS = 14;

/** One bill for the animals picked. */
export function CostForm({ target, today, kinds }: { target: Target; today: string; kinds: string[] }) {
  const id = useId();
  const [saves, setSaves] = useState(0);
  return (
    <StockForm action={logCostAction} submit="Save cost" icon="check" onDone={() => setSaves(saves + 1)}>
      <TargetFields target={target} />
      <div className="grid gap-3 md:grid-cols-2">
        <WordSelect key={saves} label="What it was for" name="kind" words={kinds} empty="Pick one" />
        <Field label="Amount" htmlFor={`${id}-amount`}><TextInput id={`${id}-amount`} name="amount" required inputMode="decimal" maxLength={AMOUNT_CHARS} placeholder="125.50" autoComplete="off" /></Field>
        <Field label="Day" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} /></Field>
        <Field label="Paid to (optional)" htmlFor={`${id}-vendor`}><TextInput id={`${id}-vendor`} name="vendor" maxLength={TEXT.line} autoComplete="off" /></Field>
        <Field label="Notes (optional)" htmlFor={`${id}-notes`} className="md:col-span-2"><TextInput id={`${id}-notes`} name="notes" maxLength={TEXT.note} autoComplete="off" /></Field>
      </div>
      <p className="text-muted">It also shows in Money. Split evenly when you pick more than one.</p>
    </StockForm>
  );
}
