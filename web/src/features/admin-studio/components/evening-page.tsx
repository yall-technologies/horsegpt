import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { readGraphHealth } from "../server/read-graph";
import { listEveningReports, listSloRules } from "../server/read-lane5";

export const eveningMetadata: Metadata = { title: "Evening report" };

export async function EveningPage() {
  await requireStudioAdmin();
  const [health, reports, slo] = await Promise.all([readGraphHealth(), listEveningReports(), listSloRules()]);
  return (
    <>
      <PageHeader title="Evening report" sub="The daily report. The speed and uptime rules are below." />
      <p>Record links to fix: {health.state === "ok" ? String(health.drift) : "Not switched on yet"}</p>
      <ul className="mt-4 grid gap-2">
        {reports.rows.map((r) => <li key={r.report_day}>{r.report_day} · {r.drift} to fix · {r.status}</li>)}
      </ul>
      <h2 className="mt-8">Speed and uptime rules</h2>
      <ul className="grid gap-2">
        {slo.rows.map((s) => <li key={s.rule_key}>{s.label} · limit {s.threshold_int} · {s.enabled ? "On" : "Off"}</li>)}
      </ul>
    </>
  );
}
