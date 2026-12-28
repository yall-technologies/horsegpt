import type { Metadata } from "next";
import { ENTITY_TYPES } from "@core/graph/entity-types";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listFieldDefinitions, type FieldRow } from "../server/read-graph";
import { saveFieldAction } from "../services/save-field-action";
import { saveFieldValueAction } from "../services/save-field-value-action";
import { StudioReasonForm } from "./studio-reason-form";

export const fieldsMetadata: Metadata = { title: "Dynamic fields" };

const TYPES: Record<string, string> = {
  text: "Text", number: "Number", date: "Date", select: "Pick list", boolean: "Yes or no", url: "Web link", id_number: "ID number",
};
const SCOPES: Record<string, string> = { public: "Every member who can see the record", owner_only: "Owner and admins only" };

const plainName = (key: string) => key.charAt(0).toUpperCase() + key.slice(1).replaceAll("_", " ");

function Pick({ label, name, value, options }: { label: string; name: string; value: string; options: [string, string][] }) {
  return (
    <label className="grid gap-1">{label}
      <select className="input min-h-12" name={name} defaultValue={value}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}

function FieldForm({ field }: { field?: FieldRow }) {
  // A saved field stays on its record type and page, so those two are only asked for a new one.
  const fixed: Record<string, string> = field
    ? { id: field.id, entity: field.target_entity_type, key: field.field_key, org: field.scope_org_uuid ?? "" } : {};
  return (
    <StudioReasonForm action={saveFieldAction} hidden={fixed} submit={field ? "Save changes" : "Add field"}>
      {field ? null : (
        <>
          <Pick label="Kind of record" name="entity" value="animal" options={ENTITY_TYPES.map((t) => [t, plainName(t)])} />
          <label className="grid gap-1">Short key (letters, numbers, underscores)<input className="input min-h-12" name="key" required /></label>
          <label className="grid gap-1">Only for one page (its ID, optional)<input className="input min-h-12" name="org" /></label>
        </>
      )}
      <label className="grid gap-1">Label<input className="input min-h-12" name="label" required defaultValue={field?.label} /></label>
      <Pick label="Type" name="type" value={field?.field_type ?? "text"} options={Object.entries(TYPES)} />
      <label className="grid gap-1">Pick list choices, one per line
        <textarea className="input" name="options" rows={3} defaultValue={field?.options_json?.join("\n")} />
      </label>
      <Pick label="Who sees it" name="scope" value={field?.visibility_scope ?? "public"} options={Object.entries(SCOPES)} />
      <label className="grid gap-1">Help text (optional)<input className="input min-h-12" name="help" defaultValue={field?.help_text ?? ""} /></label>
      <label className="grid gap-1">Order (lowest first)<input className="input min-h-12" name="sort" type="number" min={1} defaultValue={field?.sort_order} /></label>
      <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="required" defaultChecked={field?.required_for_entry} />Must be filled in</label>
      <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="active" defaultChecked={field?.active ?? true} />Switched on</label>
    </StudioReasonForm>
  );
}

export async function FieldsPage() {
  await requireStudioAdmin();
  const rows = await listFieldDefinitions();
  return (
    <>
      <PageHeader title="Dynamic fields" sub="Add a field to any kind of record without a code change. It shows on every matching page, and the record's owner fills it in." />
      <FieldForm />
      {rows.rows.length === 0 ? <div className="mt-6"><EmptyState icon="clock" title="No fields yet" body="Saved fields show on every matching page." /></div>
        : (
          <ul className="mt-6 grid gap-2">
            {rows.rows.map((r) => (
              <li key={r.id}>
                <details className="rounded-[12px] border border-line bg-card p-4">
                  <summary className="min-h-12 cursor-pointer font-semibold">
                    {plainName(r.target_entity_type)} · {r.label} · {TYPES[r.field_type]}{r.active ? "" : " · Off"}
                  </summary>
                  <FieldForm field={r} />
                </details>
              </li>
            ))}
          </ul>
        )}
      <h2 className="mt-8">Fill in a field for a member</h2>
      <StudioReasonForm action={saveFieldValueAction} hidden={{}} submit="Save value">
        <label className="grid gap-1">Record ID<input className="input min-h-12" name="entity" required /></label>
        <label className="grid gap-1">Field
          <select className="input min-h-12" name="field" required defaultValue="">
            <option value="" disabled>{rows.rows.some((r) => r.active) ? "Pick a field" : "Add a field first"}</option>
            {rows.rows.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{plainName(r.target_entity_type)} · {r.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1">Value (leave empty to clear it)<input className="input min-h-12" name="value" /></label>
      </StudioReasonForm>
    </>
  );
}
