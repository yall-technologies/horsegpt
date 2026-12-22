import type { Metadata } from "next";
import { EmptyState, PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listAiTools } from "../server/read-lane5";
import { toggleToolAction } from "../services/toggle-tool-action";
import { StudioReasonForm } from "./studio-reason-form";

export const toolsMetadata: Metadata = { title: "AI tools" };

export async function ToolsPage() {
  await requireStudioAdmin();
  const rows = await listAiTools();
  return (
    <>
      <PageHeader title="AI tools" sub="Kill switch turns a tool off immediately. Tiers stay on the registry rows." />
      {rows.rows.length === 0 ? <EmptyState icon="clock" title="No tools yet" body="The Lane 5 change file seeds the tool registry." />
        : rows.rows.map((t) => (
          <section key={t.tool_key} className="mb-3 rounded-[12px] border border-line p-4">
            <p className="font-semibold">{t.tool_key} · {t.risk_tier} · {t.enabled ? "On" : "Off"}</p>
            <StudioReasonForm action={toggleToolAction} hidden={{ key: t.tool_key, enabled: t.enabled ? "false" : "true" }}
              submit={t.enabled ? "Turn off" : "Turn on"} />
          </section>
        ))}
    </>
  );
}
