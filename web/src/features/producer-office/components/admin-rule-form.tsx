import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { money } from "@/lib/producer-core";
import { adminRuleSaveAction } from "../actions/admin-rule-save";
import type { AdminRule } from "../data/admin-read";
import { placesToText, splitsToText } from "../domain/rule-text";

const PERCENTS = [
  ["payback_pct", "Percent of fees paid back"],
  ["max_office_pct", "Most the office can keep, percent of the entry fee"],
  ["big_max_office_pct", "Most the office can keep with big added money, percent"],
  ["flyer_office_pct", "Flyer must say so when the office keeps more than, percent"],
] as const;
const CHOICES = [
  ["added_split", "How added money is split", "ratio", [["ratio", "By each division's share"], ["even", "The same to each division"]]],
  ["unfilled", "Places nobody filled", "even", [["even", "Share evenly with the filled places"], ["places", "Share by size of place"], ["keep", "Keep it, not paid out"]]],
  ["prize_tie", "Who gets the prize on a tie", "dice", [["dice", "Roll dice"], ["coin", "Flip a coin"], ["run_off", "Run off"], ["office", "The office decides"]]],
] as const;
const ROWS = { splits: 3, places: 8 } as const;

/** Change one payout rule, or add one when `rule` is left out. */
export function AdminRuleForm({ rule }: { rule?: AdminRule }) {
  const at = (name: string) => `${rule?.id ?? "new-rule"}-${name}`;
  const box = (name: string, label: string, value: string | number | null | undefined, extra: { hint?: string; required?: boolean; inputMode?: "decimal" | "numeric" } = {}) => (
    <Field label={label} htmlFor={at(name)} hint={extra.hint}>
      <TextInput id={at(name)} name={name} defaultValue={value ?? ""} required={extra.required} inputMode={extra.inputMode} aria-describedby={extra.hint ? `${at(name)}-hint` : undefined} />
    </Field>
  );
  const area = (name: string, label: string, value: string, hint: string, rows: number) => (
    <Field label={label} htmlFor={at(name)} hint={hint}>
      <TextArea id={at(name)} name={name} defaultValue={value} rows={rows} spellCheck={false} aria-describedby={`${at(name)}-hint`} />
    </Field>
  );
  return (
    <OfficeForm action={adminRuleSaveAction} submit={rule ? <>Save<span className="sr-only"> {rule.name}</span></> : "Add rule"}
      hidden={rule ? { id: rule.id } : undefined} reset={!rule} label={rule ? `Change ${rule.name}` : "Add a payout rule"}>
      {box("name", "Name", rule?.name, { required: true })}
      {box("association", "Association", rule?.association)}
      {area("note", "Note", rule?.note ?? "", "What the secretary should know about this rule.", 2)}
      {box("divisions", "Usual number of divisions", rule?.divisions, { inputMode: "numeric", hint: "Leave empty for any number." })}
      {box("gaps", "Gaps between divisions, in seconds", rule?.gaps.join(", ") ?? "0.5", { required: true, hint: "One number, or one for each step, like 0.5, 0.5, 1." })}
      {area("division_splits", "Share of the purse for each division", splitsToText(rule?.division_splits ?? {}), "One line for each number of divisions, like 4: 35, 30, 20, 15.", ROWS.splits)}
      {area("places", "Places paid", placesToText(rule?.places ?? []), "Entries from and to, then percents. One line each, like 13-20: 60, 40. The last line is like 201+: 60, 40.", ROWS.places)}
      {PERCENTS.map(([name, label]) => <div key={name}>{box(name, label, rule?.[name], { inputMode: "decimal" })}</div>)}
      {box("big_added", "Added money that counts as big, in dollars", rule?.big_added_cents == null ? "" : money(rule.big_added_cents), { inputMode: "decimal" })}
      {CHOICES.map(([name, label, start, options]) => (
        <Field key={name} label={label} htmlFor={at(name)}>
          <Select id={at(name)} name={name} defaultValue={rule?.[name] ?? start}>
            {options.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
          </Select>
        </Field>
      ))}
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="active" defaultChecked={rule?.active ?? true} className="h-5 w-5" /> In use</label>
      {box("reason", "Why are you changing it?", "", { required: true, hint: "It goes in the change log." })}
    </OfficeForm>
  );
}
