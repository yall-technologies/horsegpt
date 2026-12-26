"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { logWeightAction } from "../actions/log-weight";
import { WIDE } from "../config/limits";
import { StockForm } from "./stock-form";

const SCORES = Array.from({ length: (WIDE.scoreHigh - WIDE.scoreLow) / WIDE.score + 1 }, (_, i) => WIDE.scoreLow + i * WIDE.score);
const WEIGHT_CHARS = 5;

/** Saves one animal's weight, with a body score when wanted. */
export function WeightForm({ stockId, today, offline }: { stockId: string; today: string; offline: boolean }) {
  const id = useId();
  return (
    <StockForm action={logWeightAction} submit="Save weight" icon="check" hidden={{ ids: stockId }} keepAs={offline ? "weight" : undefined}>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Weight (lb)" htmlFor={`${id}-lb`}><TextInput id={`${id}-lb`} name="lb" required inputMode="numeric" maxLength={WEIGHT_CHARS} autoComplete="off" /></Field>
        <Field label="Body score (optional)" htmlFor={`${id}-score`}>
          <Select id={`${id}-score`} name="score" defaultValue="">
            <option value="">Not scored</option>
            {SCORES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </Field>
        <Field label="Day" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
      </div>
    </StockForm>
  );
}
