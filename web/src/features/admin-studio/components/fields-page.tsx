import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listFieldDefinitions } from "../server/read-graph";
import { saveFieldAction } from "../services/save-field-action";
import { saveFieldValueAction } from "../services/save-field-value-action";
import { StudioReasonForm } from "./studio-reason-form";

export const fieldsMetadata: Metadata = { title: "Dynamic fields" };

export async function FieldsPage() {
  await requireStudioAdmin();
  const rows = await listFieldDefinitions();
  return (
    <>
      <PageHeader title="Dynamic fields" sub="Add a metafield for any of the 24 entity types. Org-scoped fields stay with that organization." />
      <StudioReasonForm action={saveFieldAction} hidden={{}} submit="Save field">
        <label className="grid gap-1">Entity type<input className="input min-h-12" name="entity" required defaultValue="animal" /></label>
        <label className="grid gap-1">Field key<input className="input min-h-12" name="key" required /></label>
        <label className="grid gap-1">Label<input className="input min-h-12" name="label" required /></label>
        <label className="grid gap-1">Type
          <select className="input min-h-12" name="type" defaultValue="text">
            <option value="id_number">ID number</option>
            <option value="text">Text</option>
            <option value="number">Number</option>
            <option value="date">Date</option>
            <option value="select">Select</option>
            <option value="boolean">Yes or no</option>
            <option value="url">URL</option>
          </select>
        </label>
        <label className="grid gap-1">Visibility<input className="input min-h-12" name="scope" defaultValue="public" /></label>
        <label className="grid gap-1">Org UUID (optional)<input className="input min-h-12" name="org" /></label>
      </StudioReasonForm>
      <h2 className="mt-8">Save a field value</h2>
      <StudioReasonForm action={saveFieldValueAction} hidden={{}} submit="Save value">
        <label className="grid gap-1">Entity UUID<input className="input min-h-12" name="entity" required /></label>
        <label className="grid gap-1">Field UUID<input className="input min-h-12" name="field" required /></label>
        <label className="grid gap-1">Value<input className="input min-h-12" name="value" required /></label>
      </StudioReasonForm>
      {rows.rows.length === 0 ? <EmptyState icon="clock" title="No fields yet" body="Saved fields show on every matching entity shell." />
        : (
          <ul className="mt-6 grid gap-2">
            {rows.rows.map((r) => <li key={r.id}>{r.target_entity_type} · {r.label} · {r.field_type}</li>)}
          </ul>
        )}
    </>
  );
}
