import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listAiTools } from "../server/read-lane5";
import { toggleToolAction } from "../services/toggle-tool-action";
import { saveToolAction } from "../services/save-tool-action";
import { StudioReasonForm } from "./studio-reason-form";

export const toolsMetadata: Metadata = { title: "AI tools" };

export async function ToolsPage() {
  await requireStudioAdmin();
  const rows = await listAiTools();
  return (
    <>
      <PageHeader title="AI tools" sub="Every AI model follows these rows. Turn a tool off, choose what loads it, or give it to every question." />
      {rows.rows.length === 0 ? <EmptyState icon="clock" title="No tools yet" body="The Lane 5 change file seeds the tool registry." />
        : rows.rows.map((t) => (
          <section key={t.tool_key} className="mb-3 rounded-[12px] border border-line p-4">
            <p className="font-semibold">{t.tool_key} · {t.risk_tier} · {t.enabled ? "On" : "Off"}{t.always_on && <> · <span>Every question</span></>}</p>
            <StudioReasonForm action={toggleToolAction} hidden={{ key: t.tool_key, enabled: t.enabled ? "false" : "true" }}
              submit={t.enabled ? "Turn off" : "Turn on"} />
            <details className="mt-3">
              <summary className="min-h-12 cursor-pointer py-3 font-semibold">Change what loads it</summary>
              <StudioReasonForm action={saveToolAction} hidden={{ key: t.tool_key }} submit="Save">
                <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="always" defaultChecked={t.always_on} />Use it for every question</label>
                <label className="grid gap-1">Lookups and actions it holds<textarea className="input" name="ai_tools" defaultValue={t.ai_tools.join(", ")} /></label>
                <label className="grid gap-1">Words that load it (&ldquo;my horse&rdquo; also loads it when they name one of their own horses)<textarea className="input" name="words" defaultValue={t.words.join(", ")} /></label>
                <label className="grid gap-1">Pages that load it<input className="input min-h-12" name="pages" defaultValue={t.pages.join(", ")} /></label>
              </StudioReasonForm>
            </details>
          </section>
        ))}
    </>
  );
}
