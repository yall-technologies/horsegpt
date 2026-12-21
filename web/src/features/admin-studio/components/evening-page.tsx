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
      <PageHeader title="Founder evening report" sub="Daily report plus graph_health_check drift. Phone-alert SLO rules sit below." />
      <p>Graph drift: {health.state === "ok" ? String(health.drift) : "Not switched on yet"}</p>
      <ul className="mt-4 grid gap-2">
        {reports.rows.map((r) => <li key={r.report_day}>{r.report_day} · drift {r.drift} · {r.status}</li>)}
      </ul>
      <h2 className="mt-8">SLO rules</h2>
      <ul className="grid gap-2">
        {slo.rows.map((s) => <li key={s.rule_key}>{s.label} · threshold {s.threshold_int} · {s.enabled ? "On" : "Off"}</li>)}
      </ul>
    </>
  );
}
