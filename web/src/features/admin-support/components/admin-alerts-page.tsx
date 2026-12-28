import type { Metadata } from "next";
import { EmptyState, ErrorState, PageHeader } from "@core/ui";
import { requireAdmin } from "../server/admin";
import { alertLists, eveningReports, watchNow } from "../server/watch";
import { AlertList } from "./alert-list";
import { AlertNow } from "./alert-now";
import { NotOnYet, Section, when } from "./bits";

export const adminAlertsMetadata: Metadata = { title: "Alerts" };

export async function AdminAlerts() {
  await requireAdmin();
  const [now, { open, seen }, reports] = await Promise.all([watchNow(), alertLists(), eveningReports()]);
  const state = [open.state, seen.state].find((s) => s !== "ok") ?? "ok";
  const rows = [...open.rows, ...seen.rows];
  const newest = rows.map((a) => a.created_at).sort().at(-1);
  const report = reports.rows[0]?.created_at;
  return (
    <>
      <PageHeader title="Alerts" sub="Alerts show here and in the bell. Staff who turned on reminder emails or phone alerts get them there too." />
      <p className="notice mb-6 text-[15px]">
        A timed job runs these checks.{" "}
        {newest ? `Last alert written ${when(newest)}. ` : ""}
        {report ? `Last evening report written ${when(report)}.` : ""}
        {!newest && !report && state === "ok" && reports.state === "ok" ? "It has not written an alert or a report yet." : ""}
      </p>
      <Section id="now" title="Right now"><AlertNow res={now} /></Section>
      <Section id="alerts" title="Alerts" sub="The ones not seen yet come first, newest at the top.">
        {state === "error" ? <ErrorState title="The alerts didn't load" body="Reload the page to try again." />
          : state === "missing" ? <NotOnYet what="Alerts" />
          : rows.length === 0 ? <EmptyState icon="shield" title="No alerts yet" body="When something waits too long or breaks, it is listed here." />
          : <AlertList rows={rows} />}
      </Section>
    </>
  );
}
