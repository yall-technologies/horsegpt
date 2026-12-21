import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { listOpenAgTools } from "../server/read-open-ag";

export const openAgMetadata: Metadata = { title: "Open Ag" };

export async function OpenAgPage() {
  const tools = await listOpenAgTools();
  return (
    <>
      <PageHeader title="Open Ag Network" sub="MCP tools, connection-string circles, verified web finds, and the public chat API." />
      <p className="text-[15px] text-muted">Public API: POST /api/v1/chat</p>
      <ul className="mt-4 grid gap-2">
        {tools.rows.map((t) => (
          <li key={t.id} className="rounded-[12px] border border-line p-3">{t.mcp_name} · {t.enabled ? "On" : "Off"}</li>
        ))}
      </ul>
    </>
  );
}
