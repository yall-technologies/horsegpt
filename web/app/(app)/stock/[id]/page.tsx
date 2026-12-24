import { cache } from "react";
import { pageTitle } from "@core/data/page-title";
import Link from "next/link";
import { notFound } from "next/navigation";
import { HealthForm, StatusForm, StockForm, UseForm } from "@/components/stock/forms";
import { Badge } from "@core/ui/badge";
import { Button, ButtonLink } from "@core/ui/button";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { longDate, todayIn } from "@/lib/care-dates";
import { getStock } from "@/lib/data/stock";
import { kindText, STOCK_SEXES, STOCK_STATUSES, STOCK_USES, ageText, labelOf, runsByDay, runsInLast, restWarnings } from "@/lib/stock-use";
import { getTz } from "@core/config/tz";
import { deleteLineAction, deleteStockAction } from "../actions";

const readStock = cache(getStock);
export const generateMetadata = pageTitle<{ id: string }>("Stock", async ({ id }) => {
  const { stock } = await readStock(id);
  return stock && `Tag ${stock.tag}`;
});

// One animal: use log with rest warnings, health notes, details, sold/retired status.
export default async function StockPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; added?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = sp.tab === "health" || sp.tab === "details" ? sp.tab : "use";
  const today = todayIn(await getTz());
  const r = await readStock(id);
  if (r.state === "none") notFound();
  if (!r.stock) {
    return (
      <>
        <p className="mb-2"><Link href="/stock" className="underline">Back to cattle and stock</Link></p>
        {r.state === "missing" ? <EmptyState title="Stock records aren't switched on yet" body="Nothing was lost. Try again later." />
          : <ErrorState title="This animal didn't load." body="It may be a weak signal. Reload the page to try again." />}
      </>
    );
  }
  const s = r.stock;
  const log = r.use.map((u) => ({ usedOn: u.used_on, runs: u.runs }));
  const warn = s.status === "active" ? restWarnings(log, s.max_runs_per_day, today) : [];
  const days = runsByDay(log);
  const base = `/stock/${s.id}`;
  return (
    <>
      <p className="mb-2"><Link href="/stock" className="underline">Back to cattle and stock</Link></p>
      <PageHeader title={`Tag ${s.tag}`}
        sub={[labelOf(STOCK_SEXES, s.sex) ?? kindText(s.kind, s.kind_other), s.color, labelOf(STOCK_USES, s.use_for), ageText(s.born_on, today), s.weight_lb ? `${s.weight_lb} lb` : null].filter(Boolean).join(" · ")}
        action={<span className="flex gap-2">{s.status !== "active" && <Badge>{labelOf(STOCK_STATUSES, s.status)}{s.status_on ? ` ${longDate(s.status_on)}` : ""}</Badge>}{s.for_sale && <Badge tone="gold">For sale</Badge>}</span>} />
      {sp.added && <p role="status" className="mb-4 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Added. Log its runs below.</p>}
      {r.state === "error" && <div className="mb-4"><ErrorState title="Some of its records didn't load." body="Reload the page to try again." /></div>}
      <Tabs label="Animal" current={tab} items={[
        { key: "use", label: "Use and rest", href: base },
        { key: "health", label: "Health", href: `${base}?tab=health` },
        { key: "details", label: "Details", href: `${base}?tab=details` },
      ]} />

      {tab === "use" && (
        <div className="grid gap-5">
          <div className="grid grid-cols-3 gap-2 md:gap-3">
            <Card className="!p-3 md:!p-4"><p className="text-[14px] text-muted">Runs today</p><p className="text-2xl font-bold">{runsInLast(log, 1, today)} <span className="text-base font-normal text-muted">of {s.max_runs_per_day}</span></p></Card>
            <Card className="!p-3 md:!p-4"><p className="text-[14px] text-muted">Last 7 days</p><p className="text-2xl font-bold">{runsInLast(log, 7, today)}</p></Card>
            <Card className="!p-3 md:!p-4"><p className="text-[14px] text-muted">Last 30 days</p><p className="text-2xl font-bold">{runsInLast(log, 30, today)}</p></Card>
          </div>
          {warn.length > 0 && (
            <div role="status"><ul className="grid gap-2">
              {warn.map((w) => (
                <li key={w.text} className={`flex items-start gap-2 rounded-[12px] border px-3 py-2 font-semibold ${w.level === "near" ? "border-gold-line bg-gold-soft text-gold-ink" : "border-[#E7B8B1] bg-error-soft text-error"}`}>
                  <Icon name="alert" className="mt-0.5 shrink-0" />{w.text}
                </li>
              ))}
            </ul></div>
          )}
          {s.status === "active" || s.status === "resting" ? <Card><h2 className="mb-3 text-[17px]">Log use</h2><UseForm stockId={s.id} today={today} /></Card>
            : <p className="text-muted">This animal is {labelOf(STOCK_STATUSES, s.status)?.toLowerCase()}. Change its status under Details to log use again.</p>}
          <section aria-labelledby="log-h" className="grid gap-2">
            <h2 id="log-h" className="text-[17px]">Use log</h2>
            {r.use.length === 0 ? <p className="text-muted">Nothing logged yet.</p> : (
              <ul className="grid gap-2">
                {r.use.map((u) => (
                  <li key={u.id} className="flex items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2">
                    <span className="min-w-0 flex-1"><span className="font-semibold">{longDate(u.used_on)}</span> · {u.runs} {u.runs === 1 ? "run" : "runs"}{u.what ? ` · ${u.what}` : ""}
                      {days.find((d) => d.day === u.used_on && d.runs > s.max_runs_per_day) && <span className="ml-2"><Badge tone="danger">Over limit that day</Badge></span>}</span>
                    <form action={deleteLineAction}><input type="hidden" name="row" value={u.id} /><input type="hidden" name="id" value={s.id} /><input type="hidden" name="table" value="use" />
                      <Button type="submit" size="icon" variant="ghost" icon="trash" aria-label={`Delete ${u.runs} runs on ${longDate(u.used_on)}`} /></form>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {tab === "health" && (
        <div className="grid gap-5">
          <Card><h2 className="mb-3 text-[17px]">Add a health note</h2><HealthForm stockId={s.id} today={today} /></Card>
          {r.health.length === 0 ? <EmptyState icon="heart" title="No health notes yet" body="Note worming, shots, injuries or anything you notice." /> : (
            <ul className="grid gap-2">
              {r.health.map((h) => (
                <li key={h.id} className="flex items-start gap-3 rounded-[12px] border border-line bg-card px-3 py-2">
                  <span className="min-w-0 flex-1 long-text"><span className="font-semibold">{longDate(h.noted_on)}</span> · {h.note}</span>
                  <form action={deleteLineAction}><input type="hidden" name="row" value={h.id} /><input type="hidden" name="id" value={s.id} /><input type="hidden" name="table" value="health" />
                    <Button type="submit" size="icon" variant="ghost" icon="trash" aria-label={`Delete note from ${longDate(h.noted_on)}`} /></form>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "details" && (
        <div className="grid gap-5">
          <Card><h2 className="mb-3 text-[17px]">Status</h2><StatusForm stock={s} today={today} /></Card>
          <Card><h2 className="mb-3 text-[17px]">Details</h2><StockForm stock={s} /></Card>
          <form action={deleteStockAction}><input type="hidden" name="id" value={s.id} /><Button type="submit" variant="danger" icon="trash">Delete this animal</Button></form>
        </div>
      )}
    </>
  );
}
