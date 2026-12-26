import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@core/ui";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { NeedsYou } from "@features/admin-support/server";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listAsks, listRules, listSwitches } from "../server/read-studio";
import { pingGraphRpcs, readGraphHealth } from "../server/read-graph";
import { isGuardSwitch } from "../domain/locks";
import { TelemetryStrip } from "./telemetry-strip";

export const studioHomeMetadata: Metadata = { title: "Admin" };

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
        title="Admin"
        sub="How HorseGPT is running, and what needs you. Press / to find any screen."
      />
      <NeedsYou />
      <TelemetryStrip />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile label="AI chats" value="Read chats and errors" href="/admin/ai-chats" />
        <Tile label="Open asks" value={asks.state === "ok" ? String(openAsks) : asks.state === "missing" ? "Not switched on yet" : "Didn't load"} href="/admin/asks" />
        <Tile label="Rules that stop a change" value={rules.state === "ok" ? `${rulesOn} of ${rules.rows.length}` : rules.state === "missing" ? "Not switched on yet" : "Didn't load"} href="/admin/rules" />
        <Tile label="Locks" value="See what is locked" href="/admin/locks" />
        <Tile label="Safety switches on" value={switches.state === "ok" ? `${guardsOn} of ${guards.length}` : "Didn't load"} href="/admin/settings" />
        <Tile label="Shortest reason for a change" value={`${reasonMin} characters`} href="/admin/settings" />
        <Tile label="Starter" value="Keys and locks" href="/admin/starter" />
        <Tile label="System check" value="Database, AI, payments" href="/api/health" />
        <Tile label="Record links" value={health.state === "ok" ? health.drift ? `${health.drift} to fix` : "All match" : "Not switched on yet"} href="/admin/dlq" />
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
