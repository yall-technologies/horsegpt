"use client";
import { useId } from "react";
import { ReasonForm } from "@/components/admin/reason-form";
import { savePlanLimitsAction } from "../services/save-plan-limits-action";
import { PLAN_LIMIT_FIELDS, PRIORITY_CHOICES } from "../domain/plan-limit-fields";
import type { PlanLimitRow } from "../domain/plan-limit-row";

/** One plan: every limit in one form, saved together with a reason for the audit log. */
export function PlanLimitsForm({ row }: { row: PlanLimitRow }) {
  const id = useId();
  return (
    <ReasonForm action={savePlanLimitsAction} hidden={{ slug: row.slug }} idPrefix={id} rows={1}
      buttons={[{ value: "save", label: `Save ${row.name}`, variant: "primary" }]}>
      <div className="grid gap-3 sm:grid-cols-2">
        {PLAN_LIMIT_FIELDS.map((f) => {
          const fid = `${id}-${f.key}`;
          const v = row[f.key];
          const hint = [f.unit && (f.unit !== "a seat on Business" || row.per_seat) ? f.unit : null, f.hint].filter(Boolean).join(". ");
          return (
            <div key={f.key} className="field">
              <label htmlFor={fid}>{f.label}</label>
              {f.kind === "on-off" ? (
                <select id={fid} name={f.key} className="input" defaultValue={String(v)}>
                  <option value="true">On</option>
                  <option value="false">Off</option>
                </select>
              ) : f.kind === "priority" ? (
                <select id={fid} name={f.key} className="input" defaultValue={String(v)}>
                  {PRIORITY_CHOICES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              ) : (
                <input id={fid} name={f.key} className="input" type="number" inputMode="numeric" min={0} step={1}
                  defaultValue={v == null ? "" : String(v)} required={f.kind === "count"} aria-describedby={hint ? `${fid}-hint` : undefined} />
              )}
              {hint && <span id={`${fid}-hint`} className="hint">{hint}</span>}
            </div>
          );
        })}
      </div>
    </ReasonForm>
  );
}
