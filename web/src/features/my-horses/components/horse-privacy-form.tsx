"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { AUDIENCES, audienceLabel } from "@/lib/horse-privacy";
import { setHorsePrivacyAction, type PrivacyState } from "../actions/privacy-actions";

type Row = { group_key: string; label: string; audience: string; is_default: boolean; default_audience: string };

// One "Who can see" picker per kind of detail. Shown only to the horse's owner (the database returns no rows to anyone else).
export function HorsePrivacyForm({ animalId, rows }: { animalId: string; rows: Row[] }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby="privacy-h" className="grid gap-3">
      <h2 id="privacy-h" className="text-[20px]">Who can see</h2>
      {rows.map((r) => <PrivacyRow key={r.group_key} animalId={animalId} row={r} />)}
    </section>
  );
}

function PrivacyRow({ animalId, row }: { animalId: string; row: Row }) {
  const [s, action, pending] = useActionState<PrivacyState, FormData>(setHorsePrivacyAction, {});
  const id = `aud-${row.group_key}`;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="animal_id" value={animalId} />
      <input type="hidden" name="group_key" value={row.group_key} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.saved && <p role="status" className="notice">{s.saved}</p>}
      <div className="field">
        <label htmlFor={id}>Who sees {row.label.toLowerCase()}</label>
        <select id={id} name="audience" defaultValue={row.is_default ? "default" : row.audience} className="input min-h-14 md:min-h-12">
          <option value="default">Default ({audienceLabel(row.default_audience)})</option>
          {AUDIENCES.map((a) => <option key={a.value} value={a.value}>{a.label}: {a.hint}</option>)}
        </select>
      </div>
      <div><Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving..." : "Save"}</Button></div>
    </form>
  );
}
