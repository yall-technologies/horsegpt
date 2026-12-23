import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listAsks, listRules, listSwitches } from "../server/read-studio";
import { pingGraphRpcs, readGraphHealth } from "../server/read-graph";
import { isGuardSwitch } from "../domain/locks";
import { TelemetryStrip } from "./telemetry-strip";

export const studioHomeMetadata: Metadata = { title: "Founder OS · Admin Studio" };

export async function StudioHome() {
  await requireStudioAdmin();
  await pingGraphRpcs();
  const [asks, switches, rules, reasonMin, health] = await Promise.all([
    listAsks(),
    listSwitches(),
    listRules(),
    readAuditReasonMin(),
    readGraphHealth(),
  ]);
  const openAsks = asks.rows.filter((a) => a.status === "open").length;
  const guards = switches.rows.filter((s) => isGuardSwitch(s.key));
  const guardsOn = guards.filter((s) => s.enabled).length;
  const rulesOn = rules.rows.filter((r) => String(r.value).replaceAll('"', "") === "block").length;
  return (
    <>
      <PageHeader
        title="Founder OS Command Center"
        sub="Single-host command plane on admin.horsegpt.com. Press Cmd+K or / to jump to any screen."
      />
      <TelemetryStrip />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile label="Full AI Chats & Errors" value="Inspect transcripts" href="/admin/ai-chats" />
        <Tile label="Open asks" value={asks.state === "ok" ? String(openAsks) : asks.state === "missing" ? "Not switched on yet" : "Didn't load"} href="/admin/asks" />
        <Tile label="Rules on block" value={rules.state === "ok" ? `${rulesOn} of ${rules.rows.length}` : rules.state === "missing" ? "Not switched on yet" : "Didn't load"} href="/admin/rules" />
        <Tile label="Locks" value="Hooks, gate, CI" href="/admin/locks" />
        <Tile label="Guard switches on" value={switches.state === "ok" ? `${guardsOn} of ${guards.length}` : "Didn't load"} href="/admin/switches" />
        <Tile label="Audit reason minimum" value={String(reasonMin)} href="/admin/settings" />
        <Tile label="Starter" value="Clone, keys, locks" href="/admin/starter" />
        <Tile label="Health API" value="DB, AI, Stripe, DLQ" href="/api/health" />
        <Tile label="Graph health" value={health.state === "ok" ? `Drift ${health.drift}` : "Not switched on yet"} href="/admin/dlq" />
      </div>
    </>
  );
}

function Tile({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} className="rounded-[16px] border border-line bg-card p-4 no-underline hover:border-ink">
      <p className="text-[14px] text-muted">{label}</p>
      <p className="mt-1 text-[20px] font-semibold text-ink">{value}</p>
    </Link>
  );
}
