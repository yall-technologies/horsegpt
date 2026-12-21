import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { connectionJoin, persistVerifiedFind } from "../domain/public-api";
import { listOpenAgCircles, listOpenAgTools, listOpenAgWebFinds } from "../server/read-open-ag";

export const openAgMetadata: Metadata = { title: "Open Ag" };

export async function OpenAgPage() {
  const [tools, circles, finds] = await Promise.all([
    listOpenAgTools(),
    listOpenAgCircles(),
    listOpenAgWebFinds(),
  ]);
  const activeCircles = circles.rows.filter((c) => Boolean(connectionJoin(c.connection_code, circles.rows)));
  const verifiedFinds = finds.rows.filter((f) => persistVerifiedFind(f.verified, f.source_url));
  return (
    <>
      <PageHeader title="Open Ag Network" sub="MCP tools, connection-string circles, verified web finds, and the public chat API." />
      <p className="text-[15px] text-muted">Public API: POST /api/v1/chat</p>
      {tools.state === "error"
        ? <ErrorState title="MCP tools didn't load" body="Reload the page to try again." />
        : tools.rows.length === 0
          ? <EmptyState icon="clock" title="No MCP tools registered" body="Enabled Open Ag MCP tools appear here once seeded." />
          : (
            <ul className="mt-4 grid gap-2">
              {tools.rows.map((t) => (
                <li key={t.id} className="rounded-[12px] border border-line p-3">{t.mcp_name} · {t.enabled ? "On" : "Off"}</li>
              ))}
            </ul>
          )}
      <h2 className="mt-6 font-semibold">Active circles</h2>
      {circles.state === "error"
        ? <ErrorState title="Active circles didn't load" body="Reload the page to try again." />
        : activeCircles.length === 0
          ? <p className="mt-2 text-[15px] text-muted">No active connection-string circles yet.</p>
          : (
            <ul className="mt-2 grid gap-2">
              {activeCircles.map((c) => (
                <li key={c.id} className="rounded-[12px] border border-line p-3">{c.circle_name} · {c.status}</li>
              ))}
            </ul>
          )}
      <h2 className="mt-6 font-semibold">Verified web finds</h2>
      {finds.state === "error"
        ? <ErrorState title="Verified web finds didn't load" body="Reload the page to try again." />
        : verifiedFinds.length === 0
          ? <p className="mt-2 text-[15px] text-muted">No verified HTTPS web finds recorded yet.</p>
          : (
            <ul className="mt-2 grid gap-2">
              {verifiedFinds.map((f) => (
                <li key={f.id} className="rounded-[12px] border border-line p-3">
                  <a href={f.source_url} rel="noreferrer noopener" target="_blank">{f.fact_key}</a>
                </li>
              ))}
            </ul>
          )}
    </>
  );
}
