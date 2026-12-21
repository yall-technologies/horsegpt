import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listAsks, listRules, listSwitches } from "../server/read-studio";
import { pingGraphRpcs, readGraphHealth } from "../server/read-graph";
import { isGuardSwitch } from "../domain/locks";

export const studioHomeMetadata: Metadata = { title: "Admin Studio" };

export async function StudioHome() {
  await requireStudioAdmin();
  await pingGraphRpcs();
  const [asks, switches, rules, reasonMin, health] = await Promise.all([listAsks(), listSwitches(), listRules(), readAuditReasonMin(), readGraphHealth()]);
  const openAsks = asks.rows.filter((a) => a.status === "open").length;
  const guards = switches.rows.filter((s) => isGuardSwitch(s.key));
  const guardsOn = guards.filter((s) => s.enabled).length;
  const rulesOn = rules.rows.filter((r) => String(r.value).replaceAll('"', "") === "block").length;
  return (
    <>
      <PageHeader title="Admin Studio" sub="Build manager for this project. Asks, rules, locks, and guard switches live here. Product QC stays on the member-site admin." />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile label="Open asks" value={asks.state === "ok" ? String(openAsks) : asks.state === "missing" ? "Not switched on yet" : "Didn't load"} href="/admin/asks" />
        <Tile label="Rules on block" value={rules.state === "ok" ? `${rulesOn} of ${rules.rows.length}` : rules.state === "missing" ? "Not switched on yet" : "Didn't load"} href="/admin/rules" />
        <Tile label="Locks" value="Hooks, gate, CI" href="/admin/locks" />
        <Tile label="Guard switches on" value={switches.state === "ok" ? `${guardsOn} of ${guards.length}` : "Didn't load"} href="/admin/switches" />
        <Tile label="Audit reason minimum" value={String(reasonMin)} href="/admin/settings" />
        <Tile label="Starter" value="Clone, keys, locks" href="/admin/starter" />
        <Tile label="Health" value="DB, AI, Stripe, DLQ" href="/api/health" />
        <Tile label="Graph health" value={health.state === "ok" ? `Drift ${health.drift}` : "Not switched on yet"} href="/admin/dlq" />
      </div>
    </>
  );
}

function Tile({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <a href={href} className="rounded-[16px] border border-line bg-card p-4 no-underline">
      <p className="text-[14px] text-muted">{label}</p>
      <p className="mt-1 text-[22px] font-semibold text-ink">{value}</p>
    </a>
  );
}
