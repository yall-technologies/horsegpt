"use client";
import { useId } from "react";
import { ReasonForm } from "./reason-form";
import { savePromptAction } from "../services/save-prompt-action";
import { placesIn } from "../domain/check-prompt";
import type { PromptRow } from "../domain/prompt-row";

/** One of the AI's instructions: what it is for, its wording, a reason, and the way back to the version before. */
export function PromptForm({ row }: { row: PromptRow }) {
  const id = useId();
  const places = placesIn(row.body);
  return (
    <ReasonForm action={savePromptAction} hidden={{ key: row.key, version: String(row.version), before: String(row.before ?? "") }} idPrefix={id} rows={1}
      reasonLabel="Reason (kept with the new version)"
      buttons={[{ value: "save", label: "Save", variant: "primary" }, ...(row.before === null ? [] : [{ value: "back", label: `Go back to version ${row.before}`, confirm: "Tap again to go back" }])]}>
      <div className="field">
        <label htmlFor={`${id}-body`}>What the AI is told</label>
        <textarea id={`${id}-body`} name="body" className="input" rows={12} defaultValue={row.body} aria-describedby={`${id}-about`} />
        <span id={`${id}-about`} className="hint">
          {row.last ? `Version ${row.version}: ${row.last}. ` : `Version ${row.version}. `}
          {places.length > 0 && `Keep ${places.map((p) => `{{${p}}}`).join(", ")}: the app fills it in.`}
        </span>
      </div>
    </ReasonForm>
  );
}
