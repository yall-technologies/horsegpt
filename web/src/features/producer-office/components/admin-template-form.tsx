import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { CLASS_KINDS } from "@/lib/producer-core";
import { adminTemplateSaveAction } from "../actions/admin-template-save";
import type { AdminTemplate } from "../data/admin-read";

const SPARE_ROWS = 2;
const BOXES = [
  ["discipline", "Sport", "text"], ["division_count", "Divisions", "numeric"], ["d_split", "Split, seconds", "decimal"],
  ["min_age", "Youngest age", "numeric"], ["max_age", "Oldest age", "numeric"],
] as const;

/** Change one class list, or add one when `template` is left out. A row with no class name is left out. */
export function AdminTemplateForm({ template, rules }: { template?: AdminTemplate; rules: { key: string; name: string }[] }) {
  const at = (name: string) => `${template?.id ?? "new-list"}-${name}`;
  const classes = template?.classes ?? [];
  const rows = Array.from({ length: classes.length + SPARE_ROWS }, (_, i) => classes[i]);
  return (
    <OfficeForm action={adminTemplateSaveAction} submit={template ? <>Save<span className="sr-only"> {template.name}</span></> : "Add class list"}
      hidden={{ ...(template ? { id: template.id } : {}), rows: String(rows.length) }} reset={!template} label={template ? `Change ${template.name}` : "Add a class list"}>
      <Field label="Name" htmlFor={at("name")}><TextInput id={at("name")} name="name" defaultValue={template?.name} required /></Field>
      <Field label="About" htmlFor={at("about")}><TextInput id={at("about")} name="about" defaultValue={template?.about ?? ""} maxLength={300} /></Field>
      <Field label="Order in the list" htmlFor={at("sort")}><TextInput id={at("sort")} name="sort" inputMode="numeric" defaultValue={template?.sort} /></Field>
      <div key={template?.updated_at} className="grid gap-3">
        {rows.map((c, i) => (
          <fieldset key={i} className="grid gap-2 rounded-[12px] border border-line p-3 sm:grid-cols-2">
            <legend className="px-1 font-semibold">Class {i + 1}</legend>
            <Field label="Class name" htmlFor={at(`c${i}_name`)}><TextInput id={at(`c${i}_name`)} name={`c${i}_name`} defaultValue={c?.name} /></Field>
            <Field label="Type" htmlFor={at(`c${i}_kind`)}>
              <Select id={at(`c${i}_kind`)} name={`c${i}_kind`} defaultValue={c?.kind ?? "open"}>
                {CLASS_KINDS.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
              </Select>
            </Field>
            <Field label="Payout rule" htmlFor={at(`c${i}_rule`)}>
              <Select id={at(`c${i}_rule`)} name={`c${i}_rule`} defaultValue={c?.rule ?? ""}>
                <option value="">Set by hand</option>
                {rules.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
              </Select>
            </Field>
            {BOXES.map(([name, label, mode]) => (
              <Field key={name} label={label} htmlFor={at(`c${i}_${name}`)}><TextInput id={at(`c${i}_${name}`)} name={`c${i}_${name}`} inputMode={mode} defaultValue={c?.[name]} /></Field>
            ))}
            <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name={`c${i}_team_event`} defaultChecked={c?.team_event} className="h-5 w-5" /> Team event</label>
          </fieldset>
        ))}
      </div>
      <p className="text-[15px] text-muted">To remove a class, clear its name. Save to get more empty rows.</p>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="active" defaultChecked={template?.active ?? true} className="h-5 w-5" /> Producers can pick this list</label>
      <Field label="Why are you changing it?" htmlFor={at("reason")} hint="It goes in the change log."><TextInput id={at("reason")} name="reason" required aria-describedby={`${at("reason")}-hint`} /></Field>
    </OfficeForm>
  );
}
