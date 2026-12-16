import type { Metadata } from "next";
import Link from "next/link";
import { ExpenseForm, ImportForm } from "@/components/money/expense-form";
import { DeleteExpense } from "@/components/money/delete-expense";
import { Sheet } from "@/components/care/sheet";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { TzCookie } from "@/components/care/tz-cookie";
import { addDays, longDate, monthTitle, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listExpenses, moneyReport } from "@/lib/data/money";
import { KIND_LABEL, LAYOUTS, dollars, totals, type ExpenseKind } from "@/lib/expense-csv";
import { getTz } from "@/lib/tz";

export const metadata: Metadata = { title: "Money" };

const RANGES = [["year", "This year"], ["last", "Last year"], ["90", "Last 90 days"], ["all", "Everything"]] as const;

// Expenses by horse with splits, the report (totals by horse, category and month), and QuickBooks/Xero files.
export default async function MoneyPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const sp = await searchParams;
  const tz = await getTz();
  const today = todayIn(tz);
  const range = RANGES.some(([k]) => k === sp.range) ? sp.range! : "year";
  const y = Number(today.slice(0, 4));
  const [from, to] = range === "last" ? [`${y - 1}-01-01`, `${y - 1}-12-31`] : range === "90" ? [addDays(today, -90), today] : range === "all" ? ["2000-01-01", today] : [`${y}-01-01`, today];
  const [list, report, horses] = await Promise.all([listExpenses(from, to), moneyReport(from, to), listHorses()]);
  const nameOf = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const horseOpt = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const missing = list.state === "missing" || report.state === "missing";
  const failed = list.state === "error";
  const t = totals(list.rows.map((e) => ({ date: e.date, kind: e.kind, cents: e.cents, animalId: e.animalId, splits: e.splits })));
  // By horse from the backend's money_report (costs only); by category and month from the list.
  const byHorse = new Map<string, { name: string; cents: number }>();
  for (const r of report.rows) {
    if (!r.expense) continue;
    const k = r.animalId ?? "";
    byHorse.set(k, { name: r.name ?? "Not tied to a horse", cents: (byHorse.get(k)?.cents ?? 0) + r.expense });
  }
  const horseRows = [...byHorse.values()].sort((a, b) => b.cents - a.cents);
  const maxOf = (rows: { cents: number }[]) => Math.max(1, ...rows.map((r) => r.cents));
  const q = new URLSearchParams({ from, to }).toString();

  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Money" sub="What your horses cost: add expenses, split a bill between horses, and see where the money goes."
        action={<Sheet label="Add an expense" title="Add an expense" variant="primary"><ExpenseForm horses={horseOpt} today={today} /></Sheet>} />
      <p className="mb-4"><Link href="/money/bills" className="inline-flex min-h-12 items-center font-semibold">Bills from your barn or vet</Link></p>
      <nav aria-label="Dates" className="mb-5 flex flex-wrap gap-2">
        {RANGES.map(([k, label]) => (
          <Link key={k} href={`/money?range=${k}`} aria-current={k === range ? "page" : undefined}
            className={`inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] px-4 font-semibold no-underline ${k === range ? "border-ink bg-ink text-white hover:text-white" : "border-line bg-card text-ink hover:bg-soft hover:text-ink"}`}>{label}</Link>
        ))}
      </nav>
      {missing ? <NotSwitchedOn what="Expenses" /> : failed ? <ErrorState title="Expenses didn't load." body="It may be a weak signal. Reload the page to try again." /> : list.rows.length === 0 ? (
        <EmptyState icon="database" title="No expenses in these dates" body={<>Add what you paid for vet, farrier, feed and more. Costs you save on a care record show up here too. Or import a file from <Link href="#files">QuickBooks, Xero or a spreadsheet</Link>.</>}>
          <Sheet label="Add an expense" title="Add an expense" variant="primary"><ExpenseForm horses={horseOpt} today={today} /></Sheet>
        </EmptyState>
      ) : (
        <div className="grid gap-8">
          <section aria-labelledby="m-total" className="grid gap-4">
            <h2 id="m-total" className="sr-only">Totals</h2>
            <Card><p className="text-muted">Spent, {RANGES.find(([k]) => k === range)![1].toLowerCase()}</p><p className="num text-[32px] font-semibold" data-testid="money-total">{dollars(t.all)}</p>
              <p className="text-muted">{list.rows.length} expense{list.rows.length === 1 ? "" : "s"}</p></Card>
            <div className="grid gap-4 lg:grid-cols-3">
              <Bars title="By horse" rows={horseRows.map((r) => ({ label: r.name, cents: r.cents }))} max={maxOf(horseRows)} />
              <Bars title="By category" rows={t.byKind.map((r) => ({ label: KIND_LABEL[r.key as ExpenseKind] ?? r.key, cents: r.cents }))} max={maxOf(t.byKind)} />
              <Bars title="By month" rows={t.byMonth.map((r) => ({ label: monthTitle(`${r.key}-01`), cents: r.cents }))} max={maxOf(t.byMonth)} />
            </div>
          </section>

          <section aria-labelledby="m-list">
            <h2 id="m-list" className="mb-2">Expenses</h2>
            <ul className="grid gap-2">
              {list.rows.slice(0, 200).map((e) => {
                const who = e.splits.length ? e.splits.map((s) => `${nameOf.get(s.animalId) ?? "Horse"} ${dollars(s.cents)}`).join(", ") : e.animalId ? nameOf.get(e.animalId) ?? "A horse" : "Barn-wide";
                const label = `${KIND_LABEL[e.kind as ExpenseKind] ?? e.kind} ${dollars(e.cents)} on ${longDate(e.date)}`;
                return (
                  <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] border border-line bg-card px-4 py-3">
                    <span className="num min-w-0 flex-1 text-muted md:w-28 md:flex-none">{longDate(e.date)}</span>
                    <span className="order-last min-w-0 basis-full md:order-none md:basis-0 md:flex-1"><span className="long-text block font-semibold">{KIND_LABEL[e.kind as ExpenseKind] ?? e.kind}{e.vendor ? `: ${e.vendor}` : ""}</span>
                      <span className="long-text block text-[14.5px] text-muted">{who}{e.notes ? ` · ${e.notes}` : ""}</span></span>
                    {e.splits.length > 0 && <Badge tone="teal">Split</Badge>}
                    {e.fromRecord && <Badge>From a care record</Badge>}
                    <span className="num text-[18px] font-semibold">{dollars(e.cents)}</span>
                    <DeleteExpense id={e.id} label={label} />
                  </li>
                );
              })}
            </ul>
            {list.rows.length > 200 && <p className="mt-2 text-muted">Showing the newest 200. Download the file to see them all.</p>}
          </section>
        </div>
      )}

      <section id="files" aria-labelledby="m-files" className="mt-10 grid scroll-mt-4 gap-4 lg:grid-cols-2">
        <Card>
          <h2 id="m-files" className="mb-1 text-[19px]">Send to QuickBooks or Xero</h2>
          <p className="mb-3 text-muted">Download the dates shown above ({longDate(from)} to {longDate(to)}) as a CSV file.</p>
          <ul className="grid gap-3">
            {LAYOUTS.map((l) => (
              <li key={l.key}><a href={`/money/export?layout=${l.key}&${q}`} download className="inline-flex min-h-12 items-center font-semibold">Download for {l.label}</a>
                <span className="block text-[14.5px] text-muted">{l.help}</span></li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="mb-1 text-[19px]">Import expenses</h2>
          <p className="mb-3 text-muted">Add expenses from a file. Ones already here (same day, amount and name) are skipped.</p>
          <ImportForm />
        </Card>
      </section>
    </>
  );
}

function Bars({ title, rows, max }: { title: string; rows: { label: string; cents: number }[]; max: number }) {
  return (
    <Card>
      <h3 className="mb-3 text-[18px]">{title}</h3>
      {rows.length === 0 ? <p className="text-muted">Nothing yet.</p> : (
        <ul className="grid gap-3">
          {rows.slice(0, 12).map((r) => (
            <li key={r.label}>
              <div className="flex items-baseline gap-2"><span className="long-text min-w-0 flex-1">{r.label}</span><span className="num font-semibold">{dollars(r.cents)}</span></div>
              <div aria-hidden="true" className="mt-1 h-2.5 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-teal" style={{ width: `${Math.max(2, (r.cents / max) * 100)}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
