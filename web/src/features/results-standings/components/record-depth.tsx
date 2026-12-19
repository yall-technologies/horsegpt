import Link from "next/link";
import type { ResultLine } from "../domain/published-types";
import { SORTS, finalsWins, monthlyMoney, placeRates } from "../domain/record-depth";
import { LIST } from "../config/limits";
import { count, day, usd } from "./format";

// W37 (RS-39) on a horse or rider page: money by month (one series, bars with their values on hover and as a table),
// place rate per season, wins at finals and championships, and the sort row for the full list.
const PCT = 100;
const monthWord = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });

export function RecordDepth({ lines }: { lines: ResultLine[] }) {
  const months = monthlyMoney(lines, LIST.chartMonths);
  const top = Math.max(1, ...months.map((m) => m.money));
  const rates = placeRates(lines);
  const titles = finalsWins(lines);
  return (
    <>
      {months.some((m) => m.money > 0) ? (
        <section aria-labelledby="mo-h" className="grid gap-2">
          <h2 id="mo-h">Money by month</h2>
          <div className="flex h-40 items-end gap-[2px] rounded-[16px] border border-line bg-card p-3" role="img" aria-label={`Money by month, ${months.length} months; table below`}>
            {months.map((m) => (
              <div key={m.month} title={`${monthWord(m.month)}: ${usd(m.money)}`} className="flex h-full min-w-[6px] flex-1 items-end">
                <div className="w-full rounded-t-[4px] bg-teal" style={{ height: `${(m.money / top) * PCT}%` }} />
              </div>
            ))}
          </div>
          <p className="flex justify-between text-[14px] text-muted"><span>{monthWord(months[0]!.month)}</span><span>{monthWord(months.at(-1)!.month)}</span></p>
          <details><summary className="min-h-12 cursor-pointer font-semibold">Show as a table</summary>
            <table className="w-full text-[15px]"><thead><tr><th className="text-left">Month</th><th className="text-right">Money</th></tr></thead>
              <tbody>{months.map((m) => <tr key={m.month}><td>{monthWord(m.month)}</td><td className="text-right num">{usd(m.money)}</td></tr>)}</tbody></table>
          </details>
        </section>
      ) : null}
      {rates.length ? (
        <section aria-labelledby="rate-h" className="grid gap-2">
          <h2 id="rate-h">Place rate by season</h2>
          <p className="text-[15px] text-muted">Results that paid money, out of all results we hold that season.</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">{rates.map((r) => (
            <li key={r.year} className="rounded-[12px] border border-line bg-card px-3.5 py-2.5">
              <p className="text-[14.5px] font-semibold text-muted">{r.year}</p>
              <p className="text-[18px] font-bold num">{Math.round(r.rate * PCT)}%</p>
              <p className="text-[14px] text-muted num">{count(r.paid)} of {count(r.results)}</p>
            </li>
          ))}</ul>
        </section>
      ) : null}
      {titles.length ? (
        <section aria-labelledby="ti-h" className="grid gap-2">
          <h2 id="ti-h">Wins at finals and championships</h2>
          <p className="text-[15px] text-muted">First places where the event or class is named a final or championship.</p>
          <ul className="grid gap-1">{titles.map((l, i) => <li key={i}>{day(l.event_date)} · {l.event_name}{l.class_name ? ` · ${l.class_name}` : ""}</li>)}</ul>
        </section>
      ) : null}
    </>
  );
}

const SORT_WORD: Record<string, string> = { date: "Newest", money: "Most money", place: "Best place", time: "Fastest" };
export function SortRow({ base, current }: { base: string; current: string }) {
  return (
    <nav aria-label="Sort results" className="flex flex-wrap gap-2">
      {SORTS.map((s) => (
        <Link key={s} href={`${base}?sort=${s}`} aria-current={current === s ? "true" : undefined}
          className={`inline-flex min-h-12 items-center rounded-[12px] border px-3 ${current === s ? "border-teal bg-teal-soft font-semibold" : "border-line"}`}>{SORT_WORD[s]}</Link>
      ))}
    </nav>
  );
}
