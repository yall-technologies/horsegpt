import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listSpecialists } from "../server/read-lane5";
import { saveSpecialistAction } from "../services/save-specialist-action";
import { StudioReasonForm } from "./studio-reason-form";

export const specialistsMetadata: Metadata = { title: "AI specialists" };

export async function SpecialistsPage() {
  await requireStudioAdmin();
  const rows = await listSpecialists();
  return (
    <>
      <PageHeader title="AI specialists" sub="Seven specialists. Prompt, model route, tools, hops, and the enabled switch are editable here." />
      {rows.rows.length === 0 ? <EmptyState icon="clock" title="No specialists yet" body="The Lane 5 change file seeds seven rows." />
        : rows.rows.map((s) => (
          <section key={s.slug} className="mb-4 rounded-[12px] border border-line p-4">
            <p className="font-semibold">{s.label} · {s.enabled ? "On" : "Off"}</p>
            <StudioReasonForm action={saveSpecialistAction} hidden={{ slug: s.slug, enabled: s.enabled ? "false" : "true" }} submit={s.enabled ? "Turn off" : "Turn on"}>
              <label className="grid gap-1">Prompt<textarea className="input" name="prompt" defaultValue={s.system_prompt} /></label>
              <label className="grid gap-1">Model route<input className="input min-h-12" name="route" defaultValue={s.model_route} /></label>
              <label className="grid gap-1">Tool keys<input className="input min-h-12" name="tools" defaultValue={s.allowed_tool_keys.join(",")} /></label>
              <label className="grid gap-1">Max hops<input className="input min-h-12" name="hops" defaultValue={String(s.max_hops)} /></label>
            </StudioReasonForm>
          </section>
        ))}
    </>
  );
}
