import { RULE_LABEL_MAX } from "../domain/desk-rule";
import { staffWord, URGENCY } from "../domain/desk-view";
import type { SortRuleRow, Staff } from "../server/support-desk";

// What a matching rule does to the ticket.
export function SortRuleDoes({ rule, staff }: { rule?: SortRuleRow; staff: Staff[] }) {
  const key = rule?.id ?? "new";
  return (
    <>
      <div className="field">
        <label htmlFor={`${key}-urgency`}>Then mark it</label>
        <select id={`${key}-urgency`} name="urgency" className="input" defaultValue={rule?.set_urgency ?? ""}>
          <option value="">Leave urgency alone</option>
          {URGENCY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${key}-label`}>Add this label <span className="font-normal text-muted">(optional)</span></label>
        <input id={`${key}-label`} name="label" className="input" defaultValue={rule?.add_label ?? ""} maxLength={RULE_LABEL_MAX} />
      </div>
      <div className="field">
        <label htmlFor={`${key}-who`}>Give it to</label>
        <select id={`${key}-who`} name="who" className="input" defaultValue={rule?.assign_to ?? ""}>
          <option value="">Nobody</option>
          {staff.map((p) => <option key={p.user_id} value={p.user_id}>{p.name} ({staffWord(p.role)})</option>)}
        </select>
      </div>
    </>
  );
}
