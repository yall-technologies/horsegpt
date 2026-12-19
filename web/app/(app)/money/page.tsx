import type { Metadata } from "next";
import Link from "next/link";
import { ExpenseForm, ImportForm } from "@/components/money/expense-form";
import { BudgetPanel } from "@/components/money/budget-panel";
import { ReceiptAttach } from "@/components/money/receipt-button";
import { DeleteExpense } from "@/components/money/delete-expense";
import { Sheet } from "@/components/care/sheet";
import { NotSwitchedOn } from "@/components/riding/dialog";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { TzCookie } from "@/components/care/tz-cookie";
import { addDays, longDate, monthTitle, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { db } from "@core/data/db";
import { listExpenses } from "@/lib/data/money";
import { incomeByHorse } from "@/lib/data/money-extra";
import { linksFor } from "@features/uploads-documents/server";
import { recordFilesFor } from "@features/uploads-documents/server";
import { LinkEditor } from "@features/uploads-documents";
import { signedLinks } from "@features/uploads-documents/server";
import { addMonths, changeWords, compareMonths, horseByMonth, horseProfit, roiPercent } from "@/lib/money-plus";
import { KIND_LABEL, LAYOUTS, dollars, totals, type ExpenseKind } from "@/lib/expense-csv";
import { MILEAGE_RATE_CENTS_2026 } from "@/lib/schedule-f";
import { getTz } from "@core/config/tz";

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
  const ym = today.slice(0, 7);
  const [all, horses, auth] = await Promise.all([listExpenses(`${y - 1}-01-01`, today), listHorses(), db()]);
  const list = { state: all.state, rows: all.rows.filter((e) => e.date >= from && e.date <= to) };
  const nameOf = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const horseOpt = horses.rows.map((h) => ({ id: h.id, name: callName(h) }));
  const missing = all.state === "missing";
  const failed = all.state === "error";
  const asReport = (rows: typeof all.rows) => rows.map((e) => ({ date: e.date, kind: e.kind, cents: e.cents, animalId: e.animalId, splits: e.splits }));
  const t = totals(asReport(list.rows));
  const cmp = compareMonths(asReport(all.rows), ym);
  const months = [5, 4, 3, 2, 1, 0].map((n) => addMonths(ym, -n));
  const perMonth = horseByMonth(asReport(all.rows), months);
  const shown = list.rows.slice(0, 200);
  const [expLinks, expFiles] = await Promise.all([linksFor("expense", shown.map((e) => e.id)), recordFilesFor("expense", shown.map((e) => e.id))]);
  const filePaths = [...expFiles.values()].flat().map((f) => f.file_path);
  const [income, links] = await Promise.all([incomeByHorse(from, to), signedLinks([...shown.map((e) => e.receiptPath).filter((p): p is string => !!p), ...filePaths])]);
  const horseLabel = (id: string) => (id ? nameOf.get(id) ?? "A horse" : "Not tied to a horse");
  const horseRows = t.byHorse.map((r) => ({ id: r.key, name: horseLabel(r.key), cents: r.cents }));
  const profitIds = [...new Set([...horseRows.map((r) => r.id), ...[...income.map.keys()]])].filter(Boolean);
  const maxOf = (rows: { cents: number }[]) => Math.max(1, ...rows.map((r) => r.cents));
  const mapKinds = (m: Map<string, number>) => Object.fromEntries(m);
  const q = new URLSearchParams({ from, to }).toString();

  return (
    <>
      <TzCookie current={tz} />
      <PageHeader title="Money" sub="What your horses cost: add expenses, split a bill between horses, and see where the money goes."
        action={<Sheet label="Add an expense" title="Add an expense" variant="primary"><ExpenseForm horses={horseOpt} today={today} /></Sheet>} />
      <p className="mb-4 flex flex-wrap items-center gap-x-1"><Link href="/money/bills" className="inline-flex min-h-12 items-center font-semibold">Bills from your barn or vet</Link>
        {" · "}<Link href="/money/recurring" className="inline-flex min-h-12 items-center font-semibold">Recurring bills</Link>
        {" · "}<Link href="/money/mileage" className="inline-flex min-h-12 items-center font-semibold">Mileage log</Link>
        {" · "}<Link href={`/money/year-end?year=${y}`} className="inline-flex min-h-12 items-center font-semibold">Year-end report</Link></p>
      {!missing && !failed && (
        <section aria-labelledby="m-month" className="mb-8 grid gap-4">
          <h2 id="m-month">{monthTitle(`${ym}-01`)} so far</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card><p className="text-muted">This month</p><p className="num text-[26px] font-semibold" data-testid="month-now">{dollars(cmp.thisMonth.all)}</p><p className="text-muted">{cmp.thisMonth.all === 0 ? "Nothing spent yet" : "\u00a0"}</p></Card>
            <Card><p className="text-muted">{monthTitle(`${cmp.last}-01`)}</p><p className="num text-[26px] font-semibold">{dollars(cmp.lastMonth.all)}</p><p className="text-muted">This month is {changeWords(cmp.thisMonth.all, cmp.lastMonth.all)}</p></Card>
            <Card><p className="text-muted">{monthTitle(`${cmp.lastYear}-01`)}</p><p className="num text-[26px] font-semibold">{dollars(cmp.sameLastYear.all)}</p><p className="text-muted">This month is {changeWords(cmp.thisMonth.all, cmp.sameLastYear.all)}</p></Card>
            <Card><p className="text-muted">Year to date</p><p className="num text-[26px] font-semibold">{dollars(cmp.ytd.all)}</p><p className="text-muted">January to now</p></Card>
          </div>
          <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label="This month against other months, by category">
            <h3 className="mb-2 text-[18px]">By category</h3>
            <table className="w-full min-w-[480px] border-collapse"><thead><tr className="border-b border-line text-left"><th scope="col" className="py-1.5 pr-3">Category</th><th scope="col" className="pr-3 text-right">This month</th><th scope="col" className="pr-3 text-right">Last month</th><th scope="col" className="text-right">Same month last year</th></tr></thead>
              <tbody>{[...new Set([...cmp.thisMonth.byKind.keys(), ...cmp.lastMonth.byKind.keys(), ...cmp.sameLastYear.byKind.keys()])].sort((a, b) => (cmp.thisMonth.byKind.get(b) ?? 0) - (cmp.thisMonth.byKind.get(a) ?? 0)).map((k) => (
                <tr key={k} className="border-b border-line"><th scope="row" className="py-1.5 pr-3 text-left font-semibold">{KIND_LABEL[k as ExpenseKind] ?? k}</th>
                  <td className="num pr-3 text-right">{dollars(cmp.thisMonth.byKind.get(k) ?? 0)}</td><td className="num pr-3 text-right">{dollars(cmp.lastMonth.byKind.get(k) ?? 0)}</td><td className="num text-right">{dollars(cmp.sameLastYear.byKind.get(k) ?? 0)}</td></tr>))}</tbody></table>
          </Card>
          <Card className="overflow-x-auto" tabIndex={0} role="region" aria-label="Cost per horse, month by month">
            <h3 className="mb-1 text-[18px]">Cost per horse, month by month</h3>
            <p className="mb-2 text-[14.5px] text-muted">A shared bill counts each horse&apos;s part.</p>
            {perMonth.size === 0 ? <p className="text-muted">Nothing in the last six months.</p> : (
              <table className="w-full min-w-[560px] border-collapse"><thead><tr className="border-b border-line text-left"><th scope="col" className="py-1.5 pr-3">Horse</th>{months.map((m) => <th key={m} scope="col" className="pr-3 text-right">{monthTitle(`${m}-01`).replace(/ \d{4}$/, "")}</th>)}<th scope="col" className="text-right">Average</th></tr></thead>
                <tbody>{[...perMonth].map(([h, mm]) => { const sum = months.reduce((n, m) => n + (mm.get(m) ?? 0), 0); return (
                  <tr key={h} className="border-b border-line"><th scope="row" className="long-text py-1.5 pr-3 text-left font-semibold">{horseLabel(h)}</th>
                    {months.map((m) => <td key={m} className="num pr-3 text-right">{mm.get(m) ? dollars(mm.get(m)!) : "-"}</td>)}<td className="num text-right font-semibold">{dollars(Math.round(sum / months.length))}</td></tr>); })}</tbody></table>
            )}
          </Card>
          <BudgetPanel userId={auth.userId ?? "me"} spent={mapKinds(cmp.thisMonth.byKind)} />
        </section>
      )}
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

          <section aria-labelledby="m-pl">
            <h2 id="m-pl" className="mb-1">Profit or loss by horse</h2>
            <p className="mb-3 text-muted">Money in minus money spent, for {RANGES.find(([k]) => k === range)![1].toLowerCase()}. Money in counts board and lease bills that were paid, and winnings from results you hold. Anything not on file is left out, not guessed.{income.failed ? " Some income didn't load." : ""}</p>
            <ul className="grid gap-2">
              {profitIds.map((id) => {
                const inc = income.map.get(id);
                const spent = horseRows.find((r) => r.id === id)?.cents ?? 0;
                const p = horseProfit(spent, { winnings: inc?.winnings ?? null, board: inc?.board ?? 0, other: inc?.other ?? 0 });
                const roi = roiPercent(p.net, spent);
                return (
                  <li key={id} className="rounded-[14px] border border-line bg-card px-4 py-3">
                    <div className="flex flex-wrap items-baseline gap-x-4"><span className="long-text min-w-0 flex-1 font-semibold">{horseLabel(id)}</span>
                      <span className={`num text-[18px] font-semibold ${p.net < 0 ? "text-error" : ""}`}>{p.net < 0 ? "Loss " : "Profit "}{dollars(Math.abs(p.net))}</span></div>
                    <p className="text-[14.5px] text-muted">Spent {dollars(spent)} · Board and lease paid {dollars(p.board)} · {p.hasWinnings ? `Winnings ${dollars(p.winnings!)} (${inc!.winningsRuns} result${inc!.winningsRuns === 1 ? "" : "s"})` : "No winnings on file"}{roi != null && (p.board > 0 || p.hasWinnings) ? ` · Return ${roi}%` : ""}</p>
                  </li>
                );
              })}
            </ul>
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
                    {e.receiptPath && links[e.receiptPath] ? <a href={links[e.receiptPath]} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center font-semibold">View receipt<span className="sr-only"> for {label}</span></a> : e.receiptPath ? <Badge>Receipt saved</Badge> : <ReceiptAttach id={e.id} label={label} />}
                    <DeleteExpense id={e.id} label={label} />
                    <div className="basis-full grid gap-1">
                      {(expFiles.get(e.id) ?? []).length > 0 && (
                        <p className="text-[14.5px]">Files: {(expFiles.get(e.id) ?? []).map((f, i) => links[f.file_path] ? <a key={f.id} href={links[f.file_path]} target="_blank" rel="noopener noreferrer" className="mr-3 font-semibold">{f.file_name ?? `File ${i + 1}`}</a> : <span key={f.id} className="mr-3">{f.file_name ?? "File"}</span>)}</p>
                      )}
                      <LinkEditor source="expense" sourceId={e.id} initial={expLinks.get(e.id) ?? []} path="/money" />
                    </div>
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
          <h2 id="m-files" className="mb-1 text-[19px]">Send to QuickBooks, Xero or your accountant</h2>
          <p className="mb-3 text-muted">Download the dates shown above ({longDate(from)} to {longDate(to)}) as a CSV file.</p>
          <ul className="grid gap-3">
            {LAYOUTS.map((l) => (
              <li key={l.key}><a href={`/money/export?layout=${l.key}&${q}`} download className="inline-flex min-h-12 items-center font-semibold">Download for {l.label}</a>
                <span className="block text-[14.5px] text-muted">{l.help}</span></li>
            ))}
            <li><a href={`/money/export?layout=schedulef&${q}`} download className="inline-flex min-h-12 items-center font-semibold">Download Schedule F summary</a>
              <span className="block text-[14.5px] text-muted">Your costs sorted into the IRS Schedule F expense lines (feed, veterinary, car and truck and so on). Not tax advice.</span></li>
            <li><Link href={`/money/year-end?year=${y}`} className="inline-flex min-h-12 items-center font-semibold">Printable year-end report</Link>
              <span className="block text-[14.5px] text-muted">By category, by horse and by Schedule F line. Use Print, then Save as PDF. Spreadsheet files open in Excel.</span></li>
          </ul>
          <p className="mt-3 text-[14.5px] text-muted">Mileage rate for 2026: {MILEAGE_RATE_CENTS_2026} cents a mile (IRS).</p>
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
