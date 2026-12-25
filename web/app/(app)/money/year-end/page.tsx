import type { Metadata } from "next";
import Link from "next/link";
import { PrintButton } from "@/components/riding/print-button";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { longDate, todayIn } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { listExpenses } from "@/lib/data/money";
import { incomeByHorse } from "@/lib/data/money-extra";
import { KIND_LABEL, dollars, totals, type ExpenseKind } from "@/lib/expense-csv";
import { horseProfit } from "@/lib/money-plus";
import { earnedAgainstSpent } from "@/lib/earned-spent";
import { SOURCES, isMileage, scheduleFSummary } from "@/lib/schedule-f";
import { EarnedSpentSection } from "@/components/money/earned-spent";
import { typedCents } from "@core/money/cents";
import { getTz } from "@core/config/tz";

export const metadata: Metadata = { title: "Year-end report" };

// Printable year-end report: by category, by horse, income, and the Schedule F lines. Print, then Save as PDF.
export default async function YearEnd({ searchParams }: { searchParams: Promise<{ year?: string; forms?: string }> }) {
  const sp = await searchParams;
  const today = todayIn(await getTz());
  const y = /^20\d\d$/.test(sp.year ?? "") ? sp.year! : today.slice(0, 4);
  const to = y === today.slice(0, 4) ? today : `${y}-12-31`;
  const [list, horses, inc] = await Promise.all([listExpenses(`${y}-01-01`, to), listHorses(), incomeByHorse(`${y}-01-01`, to)]);
  if (list.state === "error") return <ErrorState title="The report didn't load." body="Reload the page to try again." />;
  const name = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const t = totals(list.rows.map((e) => ({ date: e.date, kind: e.kind, cents: e.cents, animalId: e.animalId, splits: e.splits })));
  const sf = scheduleFSummary(list.rows);
  const ids = [...new Set([...t.byHorse.map((r) => r.key), ...inc.map.keys()])];
  const totalsNow = earnedAgainstSpent([...inc.map.values(), inc.loose], sf.total);
  const bothCarCosts = list.rows.some(isMileage) && list.rows.some((e) => e.kind === "fuel" && !isMileage(e));
  const years = [Number(y) - 1, Number(y), Number(y) + 1].filter((n) => n <= Number(today.slice(0, 4)));
  return (
    <div className="print-sheet mx-auto grid max-w-4xl gap-5">
      <style>{`@media print { @page { margin: 14mm } aside, header, nav, .no-print { display: none !important } main { overflow: visible !important } body, .h-dvh { height: auto !important; overflow: visible !important } tr, li { break-inside: avoid } }`}</style>
      <div className="no-print flex flex-wrap items-center gap-3"><PrintButton />
        <ButtonLink href={`/money/export?layout=schedulef&from=${y}-01-01&to=${to}`} prefetch={false} icon="doc">Schedule F CSV</ButtonLink>
        <ButtonLink href={`/money/export?layout=full&from=${y}-01-01&to=${to}`} prefetch={false} icon="doc">All expenses CSV</ButtonLink>
        <Link href="/money">Back to Money</Link>
        {years.map((n) => <Link key={n} href={`/money/year-end?year=${n}`} aria-current={String(n) === y ? "page" : undefined}>{n}</Link>)}</div>
      <header><h1>Year-end report, {y}</h1><p className="text-muted">{longDate(`${y}-01-01`)} to {longDate(to)} · printed {longDate(today)} · {list.rows.length} expenses · total {dollars(t.all)}</p></header>

      <EarnedSpentSection year={y} totals={totalsNow} typedForms={sp.forms ?? ""} forms={typedCents(sp.forms)} incomeFailed={inc.failed} loose={inc.loose} bothCarCosts={bothCarCosts} />

      <section><h2 className="mb-2">Schedule F lines</h2>
        <p className="mb-2 text-[14.5px] text-muted">Your costs sorted into the expense lines of IRS Schedule F (Form 1040), Part II. This is a sorting aid for you and your accountant, not tax advice, and it does not decide whether your horses are a business. Lines marked Other expenses (32) list what is in them.</p>
        <table className="w-full border-collapse text-[15px]"><thead><tr className="border-b border-ink text-left"><th scope="col" className="py-1.5 pr-3">Line</th><th scope="col" className="pr-3">Name</th><th scope="col" className="pr-3">What is in it</th><th scope="col" className="text-right">Amount</th></tr></thead>
          <tbody>{sf.lines.map((l) => <tr key={l.line} className="border-b border-line align-top"><td className="num py-1.5 pr-3">{l.line}</td><td className="pr-3">{l.label}</td><td className="long-text pr-3">{l.parts.map((p) => `${p.name} ${dollars(p.cents)}`).join("; ")}</td><td className="num text-right">{dollars(l.cents)}</td></tr>)}
            <tr className="font-semibold"><td colSpan={3} className="py-1.5">Total expenses</td><td className="num text-right">{dollars(sf.total)}</td></tr></tbody></table></section>

      <section><h2 className="mb-2">By category</h2>
        <table className="w-full border-collapse text-[15px]"><tbody>{t.byKind.map((r) => <tr key={r.key} className="border-b border-line"><th scope="row" className="py-1.5 text-left font-normal">{KIND_LABEL[r.key as ExpenseKind] ?? r.key}</th><td className="num text-right">{dollars(r.cents)}</td></tr>)}</tbody></table></section>

      <section><h2 className="mb-2">By horse: money in, money out</h2>
        <table className="w-full border-collapse text-[15px]"><thead><tr className="border-b border-ink text-left"><th scope="col" className="py-1.5 pr-3">Horse</th><th scope="col" className="pr-3 text-right">Spent</th><th scope="col" className="pr-3 text-right">Board and lease paid</th><th scope="col" className="pr-3 text-right">Winnings</th><th scope="col" className="text-right">Net</th></tr></thead>
          <tbody>{ids.map((id) => { const i = inc.map.get(id); const spent = t.byHorse.find((r) => r.key === id)?.cents ?? 0; const p = horseProfit(spent, { winnings: i?.winnings ?? null, board: i?.board ?? 0, other: i?.other ?? 0 });
            return <tr key={id || "none"} className="border-b border-line"><th scope="row" className="long-text py-1.5 pr-3 text-left font-normal">{id ? name.get(id) ?? "A horse" : "Not tied to a horse"}</th><td className="num pr-3 text-right">{dollars(spent)}</td><td className="num pr-3 text-right">{dollars(p.board)}</td><td className="num pr-3 text-right">{p.hasWinnings ? dollars(p.winnings!) : "none on file"}</td><td className="num text-right">{dollars(p.net)}</td></tr>; })}</tbody></table>
        <p className="mt-2 text-[14.5px] text-muted">Winnings come from results you hold in the app; a horse with none on file shows that, not zero.</p></section>

      <section><h2 className="mb-2">By month</h2>
        <table className="w-full border-collapse text-[15px]"><tbody>{t.byMonth.map((r) => <tr key={r.key} className="border-b border-line"><th scope="row" className="py-1.5 text-left font-normal">{r.key}</th><td className="num text-right">{dollars(r.cents)}</td></tr>)}</tbody></table></section>
      <p className="text-[14px] text-muted">Line names from the IRS Schedule F ({SOURCES[0].url.replace("https://", "")}). Made with HorseGPT.</p>
    </div>
  );
}
