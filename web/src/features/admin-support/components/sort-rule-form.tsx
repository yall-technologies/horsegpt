import { ORDER_MAX, RULE_TOPICS } from "../domain/desk-rule";
import { TOPIC_LABEL } from "../server/support";
import type { SortRuleRow, Staff } from "../server/support-desk";
import { saveSortRuleAction } from "../services/sort-rule-save-action";
import { ReasonForm } from "./reason-form";
import { SortRuleDoes } from "./sort-rule-does";

export function SortRuleForm({ rule, staff }: { rule?: SortRuleRow; staff: Staff[] }) {
  const key = rule?.id ?? "new";
  return (
    <ReasonForm key={rule?.active === false ? "off" : "on"} action={saveSortRuleAction} idPrefix={`rule-${key}`} hidden={{ id: rule?.id ?? "", active: rule && !rule.active ? "0" : "1" }}
      reasonHint={rule ? "Every button here saves what is shown above." : undefined}
      buttons={rule
        ? [{ value: "save", label: "Save changes", variant: "primary" }, rule.active ? { value: "off", label: "Turn off" } : { value: "on", label: "Turn on" }]
        : [{ value: "save", label: "Add rule", variant: "primary" }]}>
      <div className="field">
        <label htmlFor={`${key}-name`}>Name of the rule</label>
        <input id={`${key}-name`} name="name" className="input" defaultValue={rule?.name} required minLength={2} maxLength={80} />
      </div>
      <fieldset className="grid gap-1">
        <legend className="font-semibold">Topics <span className="font-normal text-muted">(pick none for any topic)</span></legend>
        <div className="grid sm:grid-cols-2">
          {RULE_TOPICS.map((t) => (
            <label key={t} className="flex min-h-11 items-center gap-2">
              <input type="checkbox" name="topics" value={t} defaultChecked={rule?.topics.includes(t)} className="h-5 w-5" />{TOPIC_LABEL[t]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${key}-words`}>Words to look for <span className="font-normal text-muted">(optional)</span></label>
        <textarea id={`${key}-words`} name="words" className="input" rows={2} defaultValue={rule?.words.join(", ")} aria-describedby={`${key}-words-hint`} />
        <span id={`${key}-words-hint`} className="hint">Put a comma between them. Any one of them is enough.</span>
      </div>
      <div className="field">
        <label htmlFor={`${key}-child`}>About a child</label>
        <select id={`${key}-child`} name="child" className="input" defaultValue={rule?.about_child == null ? "" : rule.about_child ? "yes" : "no"}>
          <option value="">Does not matter</option>
          <option value="yes">Only when it is about a child</option>
          <option value="no">Only when it is not about a child</option>
        </select>
      </div>
      <SortRuleDoes rule={rule} staff={staff} />
      <div className="field">
        <label htmlFor={`${key}-order`}>Order</label>
        <input id={`${key}-order`} name="order" type="number" inputMode="numeric" className="input" min={0} max={ORDER_MAX} step={1} required
          defaultValue={rule?.sort ?? 100} aria-describedby={`${key}-order-hint`} />
        <span id={`${key}-order-hint`} className="hint">Lower numbers go first. The first rule that names a person wins.</span>
      </div>
    </ReasonForm>
  );
}
