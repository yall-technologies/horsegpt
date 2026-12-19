"use client";
import { useId } from "react";
import { ReasonForm } from "@/components/admin/reason-form";
import { saveSwitchAction } from "../services/save-switch-action";
import type { SwitchRow } from "../domain/switch-row";

/** One switch: what it does, whether it is on, and On / Off buttons with a reason for the audit log. */
export function SwitchForm({ row }: { row: SwitchRow }) {
  const id = useId();
  return (
    <ReasonForm action={saveSwitchAction} hidden={{ key: row.key }} idPrefix={id} rows={1}
      buttons={[{ value: "on", label: "Switch on", variant: row.enabled ? "secondary" : "primary" },
        { value: "off", label: "Switch off", variant: row.enabled ? "primary" : "secondary" }]}>
      <p className="font-semibold">{row.key.replaceAll("_", " ")} · <span aria-live="polite">{row.enabled ? "On" : "Off"}</span></p>
      <p className="text-[15px] text-muted">
        {row.description}{row.touches_money ? " Touches money: only the Owner can switch it on." : ""}
        {row.changed_at ? ` Last changed ${new Date(row.changed_at).toLocaleString()}${row.note ? `: ${row.note}` : ""}.` : ""}
      </p>
    </ReasonForm>
  );
}
