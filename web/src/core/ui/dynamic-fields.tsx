"use client";
import { useEffect, useState, type FormEvent } from "react";
import { FIELD_INPUT_PREFIX } from "@core/graph/entity-types";
import { Button } from "@core/ui/button";
import { supabaseBrowser } from "@core/supabase/client";

type FieldDef = {
  id: string; label: string; field_type: string; required_for_entry: boolean; help_text: string | null;
  options_json: string[] | null; scope_org_uuid: string | null;
};
type Values = Record<string, string>;
type Loaded = { fields: FieldDef[]; values: Values; canEdit: boolean };

const INPUT_TYPES: Record<string, string> = { date: "date", url: "url" };
const NOTHING: Loaded = { fields: [], values: {}, canEdit: false };

async function load(entityType: string, entityUuid?: string, scopeOrgUuid?: string | null): Promise<Loaded> {
  const sb = supabaseBrowser();
  const { data } = await sb.from("field_definitions")
    .select("id, label, field_type, required_for_entry, help_text, options_json, scope_org_uuid")
    .eq("target_entity_type", entityType).eq("active", true).order("sort_order").order("label");
  const fields = ((data ?? []) as FieldDef[]).filter((f) => !f.scope_org_uuid || f.scope_org_uuid === scopeOrgUuid);
  if (!entityUuid || fields.length === 0) return { fields, values: {}, canEdit: false };
  const [{ data: thing }, { data: rows }, { data: auth }] = await Promise.all([
    sb.from("things").select("entity_type").eq("thing_uuid", entityUuid).maybeSingle(),
    sb.from("field_values").select("field_id, value_text").eq("entity_uuid", entityUuid),
    sb.auth.getSession(),
  ]);
  if (thing?.entity_type !== entityType) return NOTHING;
  const canEdit = auth.session ? (await sb.rpc("can_edit_entity", { p_entity: entityUuid })).data === true : false;
  const values: Values = {};
  for (const r of (rows ?? []) as { field_id: string; value_text: string | null }[]) values[r.field_id] = r.value_text ?? "";
  return { fields, values, canEdit };
}

function FieldInput({ field, value }: { field: FieldDef; value: string }) {
  const shared = { className: "input min-h-12", name: `${FIELD_INPUT_PREFIX}${field.id}`, defaultValue: value, required: field.required_for_entry };
  const choices = field.field_type === "boolean" ? ["yes", "no"] : field.field_type === "select" ? field.options_json ?? [] : null;
  return (
    <label className="grid gap-1 text-[15px]">
      {field.label}{field.required_for_entry ? " *" : ""}
      {choices ? (
        <select {...shared}>
          <option value="">Choose one</option>
          {choices.map((c) => <option key={c} value={c}>{field.field_type === "boolean" ? (c === "yes" ? "Yes" : "No") : c}</option>)}
        </select>
      ) : (
        <input {...shared} type={INPUT_TYPES[field.field_type] ?? "text"} inputMode={field.field_type === "number" ? "decimal" : undefined} />
      )}
      {field.help_text ? <span className="text-[14px] text-muted">{field.help_text}</span> : null}
    </label>
  );
}

/** Details an admin added without a code change. With entityUuid: shows the answers, and a form to the record's owner.
 *  Without it: inputs only, to place inside the form that makes the record. */
export function DynamicFields({ entityType, entityUuid, scopeOrgUuid }: {
  entityType: string; entityUuid?: string; scopeOrgUuid?: string | null;
}) {
  const [{ fields, values, canEdit }, setLoaded] = useState<Loaded>(NOTHING);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    void load(entityType, entityUuid, scopeOrgUuid).then((next) => { if (live) setLoaded(next); });
    return () => { live = false; };
  }, [entityType, entityUuid, scopeOrgUuid]);

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving || !entityUuid) return;
    const form = new FormData(e.currentTarget);
    setSaving(true);
    const sb = supabaseBrowser();
    const next = { ...values };
    const failed: string[] = [];
    for (const f of fields) {
      const value = String(form.get(`${FIELD_INPUT_PREFIX}${f.id}`) ?? "").trim();
      if (value === (values[f.id] ?? "")) continue;
      const { error } = await sb.rpc("field_value_save", { p_entity: entityUuid, p_field: f.id, p_value: value, p_reason: "owner edit" });
      if (error) failed.push(f.label); else next[f.id] = value;
    }
    setLoaded({ fields, values: next, canEdit });
    setNote(failed.length ? { ok: false, text: `Check your answer for ${failed.join(", ")}. The rest is saved.` } : { ok: true, text: "Details saved." });
    setSaving(false);
  }

  if (fields.length === 0) return null;
  if (!entityUuid) return <>{fields.map((f) => <FieldInput key={f.id} field={f} value="" />)}</>;
  if (!canEdit) {
    const answered = fields.filter((f) => values[f.id]);
    if (answered.length === 0) return null;
    return (
      <dl className="grid gap-2 text-[15px]">
        {answered.map((f) => (
          <div key={f.id} className="flex flex-wrap justify-between gap-2">
            <dt className="text-muted">{f.label}</dt><dd className="font-semibold long-text">{values[f.id]}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <form onSubmit={save} className="grid gap-3">
      <p className="font-semibold">More details</p>
      {fields.map((f) => <FieldInput key={f.id} field={f} value={values[f.id] ?? ""} />)}
      {note ? <p role={note.ok ? "status" : "alert"} className={note.ok ? "text-[15px] text-ok" : "error-box"}>{note.text}</p> : null}
      <Button type="submit" disabled={saving}>Save details</Button>
    </form>
  );
}
