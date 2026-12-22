import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listStudioControls, listRuntimeSettings } from "../server/read-lane5";
import { saveControlAction } from "../services/save-control-action";
import { StudioReasonForm } from "./studio-reason-form";

export const controlsMetadata: Metadata = { title: "Universal editor" };

export async function ControlsPage({ q }: { q?: string }) {
  await requireStudioAdmin();
  const [controls, runtime] = await Promise.all([listStudioControls(q), listRuntimeSettings()]);
  return (
    <>
      <PageHeader title="Universal editor" sub="Search every Lane 5 control. Settings, flags, specialists, tools, and kill switches stay editable here." />
      <form className="mb-4">
        <input className="input min-h-12 w-full" name="q" defaultValue={q ?? ""} placeholder="Search controls" />
      </form>
      {controls.rows.length === 0 ? <EmptyState icon="clock" title="No controls match" body="Clear the search or run the Lane 5 change file." />
        : controls.rows.map((c) => (
          <section key={c.control_key} className="mb-3 rounded-[12px] border border-line p-4">
            <p className="font-semibold">{c.label}</p>
            <p className="text-[14px] text-muted">{c.control_key} · {c.group_key} · {c.enabled ? "On" : "Off"}</p>
            <StudioReasonForm action={saveControlAction} hidden={{ key: c.control_key, enabled: c.enabled ? "false" : "true" }}
              submit={c.enabled ? "Turn off" : "Turn on"}>
              <label className="grid gap-1">Value<input className="input min-h-12" name="value" defaultValue={c.value_text} /></label>
            </StudioReasonForm>
          </section>
        ))}
      <h2 className="mt-8">Runtime dials</h2>
      <ul className="grid gap-2">
        {runtime.rows.map((r) => (
          <li key={r.key} className="rounded-[12px] border border-line p-3">{r.label}: {r.value_int ?? r.value_text}</li>
        ))}
      </ul>
    </>
  );
}
