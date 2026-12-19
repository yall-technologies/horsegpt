"use client";
import { useId } from "react";
import { ReasonForm } from "@/components/admin/reason-form";
import { savePhoneCountryAction } from "../services/save-phone-country-action";
import type { PhoneCountryRow } from "../domain/phone-country-row";

const FIELDS = [
  { key: "name", label: "Name", type: "text" },
  { key: "dial", label: "Dial code (+)", type: "text" },
  { key: "national_min", label: "Fewest digits", type: "number" },
  { key: "national_max", label: "Most digits", type: "number" },
  { key: "sort_order", label: "Order in the list", type: "number" },
] as const;

/** One country (or a new one when row is null): on/off, its number rules and order, saved with a reason. */
export function PhoneCountryForm({ row }: { row: PhoneCountryRow | null }) {
  const id = useId();
  return (
    <ReasonForm action={savePhoneCountryAction} hidden={row ? { code: row.code } : {}} idPrefix={id} rows={1}
      buttons={[{ value: "save", label: row ? `Save ${row.code}` : "Add country", variant: "primary" }]}>
      <div className="grid gap-3 sm:grid-cols-3">
        {!row && (
          <div className="field"><label htmlFor={`${id}-code`}>Country code</label>
            <input id={`${id}-code`} name="code" className="input" required placeholder="GB" autoCapitalize="characters" /></div>
        )}
        <div className="field"><label htmlFor={`${id}-enabled`}>Texts</label>
          <select id={`${id}-enabled`} name="enabled" className="input" defaultValue={String(row?.enabled ?? true)} disabled={row?.code === "US"}>
            <option value="true">On</option><option value="false">Off</option>
          </select>
          {row?.code === "US" && <input type="hidden" name="enabled" value="true" />}
        </div>
        {FIELDS.map((f) => (
          <div key={f.key} className="field"><label htmlFor={`${id}-${f.key}`}>{f.label}</label>
            <input id={`${id}-${f.key}`} name={f.key} className="input" type={f.type} required
              inputMode={f.type === "number" || f.key === "dial" ? "numeric" : undefined}
              defaultValue={row ? String(row[f.key]) : ""} /></div>
        ))}
      </div>
    </ReasonForm>
  );
}
