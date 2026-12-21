"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@core/supabase/client";

type FieldDef = {
  id: string; field_key: string; label: string; field_type: string; required_for_entry: boolean;
};

export function DynamicFields({
  entityType, entityUuid, scopeOrgUuid,
}: {
  entityType: string; entityUuid: string; scopeOrgUuid?: string | null;
}) {
  const [fields, setFields] = useState<FieldDef[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    const sb = supabaseBrowser();
    void sb.from("field_definitions").select("id, field_key, label, field_type, required_for_entry, scope_org_uuid")
      .eq("target_entity_type", entityType).eq("active", true)
      .then(({ data }) => {
        const rows = ((data ?? []) as (FieldDef & { scope_org_uuid: string | null })[])
          .filter((r) => !scopeOrgUuid || !r.scope_org_uuid || r.scope_org_uuid === scopeOrgUuid);
        setFields(rows);
      });
    if (entityUuid) {
      void sb.from("field_values").select("field_id, value_text").eq("entity_uuid", entityUuid)
        .then(({ data }) => {
          const next: Record<string, string> = {};
          for (const row of (data ?? []) as { field_id: string; value_text: string | null }[]) {
            next[row.field_id] = row.value_text ?? "";
          }
          setValues(next);
        });
    }
  }, [entityType, entityUuid, scopeOrgUuid]);
  if (fields.length === 0) return null;
  return (
    <fieldset className="grid gap-3">
      <legend className="font-semibold">More details</legend>
      {fields.map((f) => (
        <label key={f.id} className="grid gap-1 text-[15px]">
          {f.label}{f.required_for_entry ? " *" : ""}
          <input className="input min-h-12" name={f.field_key} defaultValue={values[f.id] ?? ""}
            required={f.required_for_entry} />
        </label>
      ))}
    </fieldset>
  );
}
