"use client";
import { useId } from "react";
import { alwaysOn, ruleId, type DeskRule } from "../domain/rule-desk";
import { ruleSetAction } from "../services/rule-set-action";
import { ReasonForm } from "./reason-form";
import { RuleValueField } from "./rule-value-field";

/** One rule: its box, why it changes, and Save. */
export function RuleForm({ rule }: { rule: DeskRule }) {
  const id = useId();
  if (alwaysOn(rule)) return <RuleFixed rule={rule} />;
  return (
    <ReasonForm action={ruleSetAction} hidden={{ rule: ruleId(rule), was: JSON.stringify(rule.value) }} idPrefix={id} rows={1}
      buttons={[{ value: "save", label: "Save", variant: "primary" }]}>
      <RuleValueField rule={rule} id={id} />
    </ReasonForm>
  );
}

function RuleFixed({ rule }: { rule: DeskRule }) {
  return <p><span className="font-semibold">{rule.label}</span> <span className="text-muted">Always on. Without it nobody could sign in, get help or turn a switch back.</span></p>;
}
