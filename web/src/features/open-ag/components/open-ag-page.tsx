import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { connectionJoin } from "../domain/public-api";
import { webFinds } from "../domain/web-finds";
import { listOpenAgCircles, listOpenAgTools, listOpenAgWebFinds } from "../server/read-open-ag";
import { WebFindList } from "./web-find-list";

export const openAgMetadata: Metadata = { title: "Open Ag" };

export async function OpenAgPage() {
  const [tools, circles, finds] = await Promise.all([
    listOpenAgTools(),
    listOpenAgCircles(),
    listOpenAgWebFinds(),
  ]);
  const activeCircles = circles.rows.filter((c) => Boolean(connectionJoin(c.connection_code, circles.rows)));
  return (
    <>
      <PageHeader title="Open Ag Network" sub="MCP tools, circles, facts found on the web, and the public chat API." />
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
          ? <p className="mt-2 text-[15px] text-muted">No circles yet: there is no screen that makes one. Groups is where people get together today.</p>
          : (
            <ul className="mt-2 grid gap-2">
              {activeCircles.map((c) => (
                <li key={c.id} className="rounded-[12px] border border-line p-3">{c.circle_name} · {c.status}</li>
              ))}
            </ul>
          )}
      <h2 className="mt-6 font-semibold">Facts found on the web</h2>
      {finds.state === "ok" ? <WebFindList finds={webFinds(finds.rows)} /> : <ErrorState title="Facts from the web didn't load" body="Reload the page to try again." />}
    </>
  );
}
