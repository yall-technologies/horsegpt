"use client";
import { useId } from "react";
import { ruleId, type DeskRule } from "../domain/rule-desk";
import { rulePlanAction } from "../services/rule-plan-action";
import { ReasonForm } from "./reason-form";
import { RuleValueField } from "./rule-value-field";

/** The same change at a later time, or sent to the Owner when this person may not make it. */
export function RuleLaterForm({ rule, askOwner }: { rule: DeskRule; askOwner: boolean }) {
  const id = useId();
  return (
    <ReasonForm action={rulePlanAction} hidden={{ rule: ruleId(rule) }} idPrefix={id} rows={1}
      buttons={[{ value: "plan", label: askOwner ? "Ask the Owner" : "Set for that time", variant: "primary" }]}>
      <RuleValueField rule={rule} id={id} />
      <div className="field">
        <label htmlFor={`${id}-when`}>{askOwner ? "When it should start (leave empty for right away)" : "When it should start"}</label>
        <input id={`${id}-when`} name="when" type="datetime-local" className="input" required={!askOwner} aria-describedby={`${id}-zone`} />
        <span id={`${id}-zone`} className="hint">Central time. The site looks for planned changes every few minutes.</span>
      </div>
    </ReasonForm>
  );
}
