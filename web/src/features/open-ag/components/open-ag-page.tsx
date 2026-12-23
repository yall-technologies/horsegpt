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
      <PageHeader title="Open Ag Network" sub="Tools, groups and checked facts from other farm apps" />
      {tools.state === "error"
        ? <ErrorState title="The tools didn't load" body="Reload the page to try again." />
        : tools.rows.length === 0
          ? <EmptyState icon="clock" title="No tools connected yet" body="Farm apps that connect to HorseGPT show here." />
          : (
            <ul className="mt-4 grid gap-2">
              {tools.rows.map((t) => (
                <li key={t.id} className="rounded-[14px] bg-card p-4">{t.mcp_name} · {t.enabled ? "On" : "Off"}</li>
              ))}
            </ul>
          )}
      <h2 className="mt-6 font-semibold">Groups</h2>
      {circles.state === "error"
        ? <ErrorState title="Your groups didn't load" body="Reload the page to try again." />
        : activeCircles.length === 0
          ? <p className="mt-2 text-[15px] text-muted">No groups yet.</p>
          : (
            <ul className="mt-2 grid gap-2">
              {activeCircles.map((c) => (
                <li key={c.id} className="rounded-[14px] bg-card p-4">{c.circle_name} · {c.status}</li>
              ))}
            </ul>
          )}
      <h2 className="mt-6 font-semibold">Checked facts</h2>
      {finds.state === "error"
        ? <ErrorState title="The checked facts didn't load" body="Reload the page to try again." />
        : verifiedFinds.length === 0
          ? <p className="mt-2 text-[15px] text-muted">None yet.</p>
          : (
            <ul className="mt-2 grid gap-2">
              {verifiedFinds.map((f) => (
                <li key={f.id} className="rounded-[14px] bg-card p-4">
                  <a href={f.source_url} rel="noreferrer noopener" target="_blank">{f.fact_key}</a>
                </li>
              ))}
            </ul>
          )}
    </>
  );
}
