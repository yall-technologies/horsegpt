"use client";
import { useId } from "react";
import { ReasonForm } from "./reason-form";
import { saveAiAccountAction } from "../services/save-ai-account-action";
import type { AiPool } from "../domain/ai-pool-rows";

type Account = AiPool["accounts"][number];

/** One AI account (or a new one): name, https address, share of traffic, on/off and a write-only key. */
export function AiAccountForm({ row }: { row: Account | null }) {
  const id = useId();
  return (
    <ReasonForm action={saveAiAccountAction} hidden={row ? { id: row.id } : {}} idPrefix={id} rows={1}
      buttons={[{ value: "save", label: row ? `Save ${row.label}` : "Add account", variant: "primary" }]}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="field"><label htmlFor={`${id}-label`}>Name (admins only)</label>
          <input id={`${id}-label`} name="label" className="input" required defaultValue={row?.label ?? ""} placeholder="Ollama main" /></div>
        <div className="field"><label htmlFor={`${id}-url`}>Address (https only)</label>
          <input id={`${id}-url`} name="base_url" className="input" type="url" required inputMode="url" defaultValue={row?.base_url ?? "https://ollama.com/v1"} /></div>
        <div className="field"><label htmlFor={`${id}-share`}>Share of traffic (1 to 100)</label>
          <input id={`${id}-share`} name="share" className="input" type="number" min={1} max={100} required inputMode="numeric" defaultValue={String(row?.share_of_traffic ?? 100)} />
          <span className="hint">Among accounts at the same priority, requests split by these numbers.</span></div>
        <div className="field"><label htmlFor={`${id}-enabled`}>Traffic</label>
          <select id={`${id}-enabled`} name="enabled" className="input" defaultValue={String(row?.enabled ?? true)}>
            <option value="true">On</option><option value="false">Off</option></select></div>
        <div className="field sm:col-span-2"><label htmlFor={`${id}-runs`}>Runs on</label>
          <select id={`${id}-runs`} name="runs_on" className="input" defaultValue={row?.runs_on ?? "cloud"}>
            <option value="cloud">A cloud service</option><option value="own">Our own computer</option></select>
          <span className="hint">A cloud account is used only while the Cloud AI switch is on.</span></div>
        <div className="field sm:col-span-2"><label htmlFor={`${id}-key`}>{row?.has_key ? "New key (leave blank to keep the saved one)" : "Key"}</label>
          <input id={`${id}-key`} name="key" className="input" type="password" autoComplete="off" required={!row} />
          <span className="hint">Kept in the key store. Nobody can read it back, admins included.</span></div>
      </div>
    </ReasonForm>
  );
}
