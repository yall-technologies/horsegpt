import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/data/admin";
import { aiUsage, configuredModels, listRuns, monthToDateUsd } from "@/lib/data/admin-quality";
import { Card, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { DataTable, FilterLinks, NotOnYet, Section, StatTile, day, num, td, usd } from "@/components/admin/bits";

export const metadata: Metadata = { title: "AI and cost (admin)" };
const ROUTE_NAMES: Record<string, string> = { fast: "Fast route (small talk)", tools: "Default route: HorseGPT Fast (lookups and web)", deep: "HorseGPT Deep (research, plans)", vision: "Photos and papers" };
const RANGES = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]] as const;

export default async function AiCost({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin();
  const { days: raw = "30" } = await searchParams;
  const days = RANGES.some(([k]) => k === raw) ? Number(raw) : 30;
  const [{ usage, top, capUsd }, runs, mtd] = await Promise.all([aiUsage(days), listRuns(50), monthToDateUsd()]);
  const models = configuredModels();
  const cap = capUsd ?? models.capUsd; // the admin setting first, then AI_MONTHLY_CAP_USD, then 500
  const byModel = new Map<string, { calls: number; tin: number; tout: number; cents: number }>();
  for (const r of usage.rows) {
    const m = byModel.get(r.model) ?? { calls: 0, tin: 0, tout: 0, cents: 0 };
    m.calls += Number(r.calls); m.tin += Number(r.tokens_in); m.tout += Number(r.tokens_out); m.cents += Number(r.cost_cents);
    byModel.set(r.model, m);
  }
  const total = [...byModel.values()].reduce((t, m) => ({ calls: t.calls + m.calls, cents: t.cents + m.cents }), { calls: 0, cents: 0 });
  const byDay = new Map<string, number>();
  for (const r of usage.rows) byDay.set(r.day, (byDay.get(r.day) ?? 0) + Number(r.cost_cents));
  const dayRows = [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  const seen = [...new Set(runs.rows.map((r) => r.model).filter(Boolean))] as string[];
  return (
    <>
      <PageHeader title="AI models and cost" sub="Which models answer, how many calls they take and what they cost. Read from the usage records; nothing is estimated." />
      <Section id="models" title="Models in use" sub="What answers really use, read from the same environment settings. Change them there; no code change needed.">
        <p className="text-[15px]">Ollama main key: <strong>{models.keys.main ? "set" : "not set"}</strong>. Backup key: <strong>{models.keys.backup ? "set" : "not set"}</strong>.
          {!models.keys.main && !models.keys.backup && <> <span className="font-semibold">No key means no answers: add OLLAMA_API_KEY.</span></>}</p>
        <div className="grid gap-3 md:grid-cols-2">
          {models.routes.map((m) => (
            <Card key={m.route} className="grid gap-1">
              <p className="text-[14px] font-semibold text-muted">{ROUTE_NAMES[m.route]}</p>
              <p className="text-[17px] font-semibold long-text">{m.model}</p>
              <p className="text-[14px] text-muted long-text">Tries in order (at most {models.maxSlots}, each key): {m.tries.join(", ")}</p>
            </Card>
          ))}
        </div>
        <p className="text-[15px] text-muted">Monthly AI cap: <strong className="text-ink">{usd(cap * 100)}</strong>
          {capUsd ? " (admin setting)" : " (AI_MONTHLY_CAP_USD, default 500)"}. Spent this month: <strong className="text-ink">{mtd == null ? "unknown" : usd(mtd * 100)}</strong>.
          At the cap, new answers pause until the 1st. Ollama bills per token on its own plan, so cost counts only models with a known price (set more in AI_PRICES_JSON); tokens are always counted.
          {seen.length > 0 && <> Models seen in answer test runs: {seen.join(", ")}.</>}</p>
      </Section>
      <Section id="usage" title="Usage and cost">
        <FilterLinks label="Date range" current={String(days)} items={RANGES.map(([k, l]) => ({ key: k, label: `Last ${l}`, href: `/admin/ai?days=${k}` }))} />
        {usage.state === "error" ? <ErrorState title="Usage didn't load" body="Reload the page to try again." />
          : usage.state === "missing" ? <NotOnYet what="The AI usage record" icon="database"
              body="Each AI call will be written with its model, tokens and cost. Until then there is no cost data to show, so this page shows none." />
          : usage.rows.length === 0 ? <EmptyState icon="chat" title="No AI calls recorded in this range" body="Cost shows up here after members ask questions." />
          : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatTile label={`Cost, last ${days} days`} n={usd(total.cents)} state="ok" />
                <StatTile label="AI calls" n={total.calls} state="ok" />
                <StatTile label="Cost per call" n={total.calls ? usd(total.cents / total.calls) : "—"} state="ok" />
              </div>
              <DataTable caption="Usage by model" head={["Model", "Calls", "Tokens in", "Tokens out", "Cost"]}>
                {[...byModel.entries()].sort((a, b) => b[1].cents - a[1].cents).map(([model, m]) => (
                  <tr key={model}>
                    <td className={`${td} long-text`}>{model}</td>
                    <td className={`${td} tabular-nums`}>{num(m.calls)}</td>
                    <td className={`${td} tabular-nums`}>{num(m.tin)}</td>
                    <td className={`${td} tabular-nums`}>{num(m.tout)}</td>
                    <td className={`${td} tabular-nums`}>{usd(m.cents)}</td>
                  </tr>
                ))}
              </DataTable>
              <div className="grid gap-5 lg:grid-cols-2">
                <div className="grid content-start gap-2">
                  <h3>By day</h3>
                  <DataTable caption="Cost by day, newest first" head={["Day", "Cost"]}>
                    {dayRows.map(([d, c]) => <tr key={d}><td className={`${td} tabular-nums`}>{day(d)}</td><td className={`${td} tabular-nums`}>{usd(c)}</td></tr>)}
                  </DataTable>
                </div>
                <div className="grid content-start gap-2">
                  <h3>Members who used the most</h3>
                  {top.state !== "ok" || top.rows.length === 0 ? <p className="text-muted">No per-member numbers yet.</p> : (
                    <DataTable caption="Top members by AI cost" head={["Member", "Calls", "Cost"]}>
                      {top.rows.map((u) => (
                        <tr key={u.member_no}>
                          <td className={td}><Link href={`/admin/members/${u.member_no}`}>{u.display_name}</Link></td>
                          <td className={`${td} tabular-nums`}>{num(u.calls)}</td>
                          <td className={`${td} tabular-nums`}>{usd(u.cost_cents)}</td>
                        </tr>
                      ))}
                    </DataTable>
                  )}
                </div>
              </div>
            </>
          )}
      </Section>
    </>
  );
}
