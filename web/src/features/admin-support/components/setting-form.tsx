"use client";
import { useId } from "react";
import { ReasonForm } from "./reason-form";
import { saveSettingAction } from "../services/save-setting-action";
import { showSetting } from "../domain/show-setting";
import { choicesFor } from "../domain/ai-use-choices";
import type { SettingRow } from "../domain/setting-row";

/** One setting: its plain name, its allowed range, the box to change it and a reason for the audit log. */
export function SettingForm({ row }: { row: SettingRow }) {
  const id = useId();
  const range = row.min_value != null || row.max_value != null
    ? `Allowed: ${row.min_value ?? "any"} to ${row.max_value ?? "any"}${row.unit ? ` (${row.unit})` : ""}.` : null;
  const hint = [row.description, range, row.owner_only ? "Only the Owner can change this." : null].filter(Boolean).join(" ");
  const current = showSetting(row);
  const choices = choicesFor(row.key);
  return (
    <ReasonForm action={saveSettingAction} hidden={{ key: row.key }} idPrefix={id} rows={1}
      buttons={[{ value: "save", label: "Save", variant: "primary" }]}>
      <div className="field">
        <label htmlFor={`${id}-value`}>{row.label ?? row.key}</label>
        {choices ? (
          <select id={`${id}-value`} name="value" className="input" defaultValue={current} aria-describedby={`${id}-about`}>
            {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        ) : row.value_kind === "boolean" ? (
          <select id={`${id}-value`} name="value" className="input" defaultValue={current} aria-describedby={`${id}-about`}>
            <option value="true">On</option>
            <option value="false">Off</option>
          </select>
        ) : row.value_kind === "json" ? (
          <textarea id={`${id}-value`} name="value" className="input font-mono" rows={4} defaultValue={current} aria-describedby={`${id}-about`} />
        ) : (
          <input id={`${id}-value`} name="value" className="input" defaultValue={current} aria-describedby={`${id}-about`}
            inputMode={row.value_kind === "integer" ? "numeric" : row.value_kind === "number" ? "decimal" : "text"}
            min={row.min_value ?? undefined} max={row.max_value ?? undefined} maxLength={row.max_length ?? undefined}
            type={row.value_kind === "integer" || row.value_kind === "number" ? "number" : "text"}
            step={row.value_kind === "number" ? "any" : undefined} />
        )}
        <span id={`${id}-about`} className="hint">{hint}</span>
      </div>
    </ReasonForm>
  );
}
