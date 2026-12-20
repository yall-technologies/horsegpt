import type { Metadata } from "next";
import { PageHeader } from "@core/ui";
import { readAuditReasonMin } from "@core/policy/audit-reason";
import { requireStudioAdmin } from "../server/require-studio-admin";
import { listAsks, listSwitches } from "../server/read-studio";

export const studioHomeMetadata: Metadata = { title: "Admin Studio" };

export async function StudioHome() {
  await requireStudioAdmin();
  const [asks, switches, reasonMin] = await Promise.all([listAsks(), listSwitches(), readAuditReasonMin()]);
  const openAsks = asks.rows.filter((a) => a.status === "open").length;
  const on = switches.rows.filter((s) => s.enabled).length;
  return (
    <>
      <PageHeader title="Admin Studio" sub="Build control. Limits, switches and rule modes are rows, logged when they change." />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Tile label="Open asks" value={asks.state === "ok" ? String(openAsks) : asks.state === "missing" ? "Not switched on yet" : "Didn't load"} href="/admin/asks" />
        <Tile label="Switches on" value={switches.state === "ok" ? `${on} of ${switches.rows.length}` : "Didn't load"} href="/admin/switches" />
        <Tile label="Audit reason minimum" value={String(reasonMin)} href="/admin/settings" />
        <Tile label="Starter" value="Clone, keys, locks" href="/admin/starter" />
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
