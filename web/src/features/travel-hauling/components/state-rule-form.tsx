"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { US_STATES } from "@/lib/travel/states";
import { saveEntryRuleAction } from "../actions/entry-rules";
import { RULE_FIELDS, RULE_MAX } from "../domain/entry-rule-form";
import type { FormResult } from "../domain/form";
import type { EntryRule } from "../domain/papers";

/** Staff only: correct a state's rule, or add one that's missing. */
export function StateRuleForm({ rule }: { rule?: EntryRule }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(saveEntryRuleAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3 border-t border-line py-3">
      {rule ? <input type="hidden" name="state" value={rule.state} /> : (
        <Field label="State" htmlFor={`${id}s`}><Select id={`${id}s`} name="state" required><option value="">Pick a state</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></Field>
      )}
      {RULE_FIELDS.map((f) => (
        <Field key={f.name} label={f.label} htmlFor={`${id}${f.name}`}>
          {f.kind === "days" ? <TextInput id={`${id}${f.name}`} name={f.name} type="number" inputMode="numeric" min={1} max={f.max} defaultValue={rule?.[f.from] ?? ""} />
            : f.kind === "line" ? <TextInput id={`${id}${f.name}`} name={f.name} required={f.required} maxLength={f.max} defaultValue={rule?.[f.from] ?? ""} />
              : <TextArea id={`${id}${f.name}`} name={f.name} required={f.required} maxLength={RULE_MAX} defaultValue={rule?.[f.from] ?? ""} />}
        </Field>
      ))}
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">Save rule, checked today</Submit>
    </form>
  );
}
