import Link from "next/link";
import { count, day, eventHref, historyHref, timeOrScore, usd } from "@/components/results/format";
import { placeLabel } from "@/lib/data/results-read";
import type { Best } from "@/lib/best-results";
import { headToHead, perRun } from "../domain/compare";
import { percent, type Rates } from "../domain/form";
import { heldOf } from "../domain/held";
import type { RecordLine } from "../domain/lines";
import type { Side } from "../domain/compare-side";

export type Compared = { side: Side; name: string; lines: RecordLine[]; rates: Rates; bests: Best[] };

const share = (part: number, whole: number) => (whole ? `${percent(part, whole)}%` : "None yet");
const bestText = (b: Best | undefined) => (b ? timeOrScore(b.win === "fastest" ? b.value : null, b.win === "fastest" ? null : b.value) : null) ?? "None held";

function rowsFor(a: Compared, b: Compared): { label: string; sub?: string; values: [string, string] }[] {
  const both = <T,>(of: (c: Compared) => T): [T, T] => [of(a), of(b)];
  const sports = a.bests.filter((x) => b.bests.some((y) => y.sport === x.sport));
  const each = (c: Compared) => { const n = perRun(c.rates); return n == null ? "None yet" : usd(Math.round(n)); };
  return [
    { label: "Runs", values: both((c) => count(c.rates.runs)) },
    { label: "Money counted", values: both((c) => usd(c.rates.money)) },
    { label: "Money per run", values: both(each) },
    { label: "Won", values: both((c) => share(c.rates.won, c.rates.runs)) },
    { label: "Got a check", values: both((c) => share(c.rates.paid, c.rates.runs)) },
    ...sports.map((s) => ({ label: "Best", sub: s.sport, values: both((c) => bestText(c.bests.find((x) => x.sport === s.sport))) })),
    { label: "Results held since", values: both((c) => day(heldOf(c.lines).since)) },
  ];
}

export function CompareTable({ a, b }: { a: Compared; b: Compared }) {
  const h = headToHead(a.lines, b.lines);
  return (
    <>
      <div className="overflow-hidden rounded-[16px] border border-line bg-card">
        <table className="w-full table-fixed text-[15.5px]">
          <caption className="sr-only">Results side by side</caption>
          <thead>
            <tr className="border-b border-line align-top">
              <td className="w-[30%] p-3" />
              {[a, b].map((c, i) => <th key={i} scope="col" className="p-3 text-left long-text"><Link href={historyHref(c.side.kind, c.side.src, c.side.ref)} className="inline-flex min-h-12 items-center underline">{c.name}</Link></th>)}
            </tr>
          </thead>
          <tbody>
            {rowsFor(a, b).map((r) => (
              <tr key={r.label + (r.sub ?? "")} className="border-b border-line last:border-0 align-top">
                <th scope="row" className="p-3 text-left font-normal text-muted"><span>{r.label}</span>{r.sub && <span className="block text-[14px]">{r.sub}</span>}</th>
                {r.values.map((v, i) => <td key={i} className="p-3 font-semibold num">{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section aria-labelledby="h2h-h" className="grid gap-2">
        <h2 id="h2h-h">Head to head</h2>
        {!h.meetings.length ? <p className="rounded-[16px] border border-line bg-card p-4">They haven&apos;t met in the same class at any show we hold.</p> : (
          <>
            <p className="text-[17px]" data-testid="h2h-score"><strong className="long-text">{a.name}</strong> <span className="font-bold num">{h.a}</span> · <strong className="long-text">{b.name}</strong> <span className="font-bold num">{h.b}</span></p>
            <p className="text-[15px] text-muted">Counts who placed better in the same class and round. When the source doesn&apos;t say, nobody gets the point.</p>
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {h.meetings.map((m, i) => (
                <li key={i} className="grid gap-1 px-4 py-3">
                  <p className="font-semibold long-text">{m.a.event_src && m.a.event_ref ? <Link href={eventHref(m.a.event_src, m.a.event_ref)} className="underline">{m.a.event_name ?? "Event"}</Link> : m.a.event_name}</p>
                  <p className="text-[14.5px] text-muted long-text">{[day(m.a.event_date), m.a.class_name].filter(Boolean).join(" · ")}</p>
                  <div className="grid grid-cols-2 gap-3 text-[15px]">
                    {[m.a, m.b].map((l, k) => <p key={k} className={m.ahead === (k ? "b" : "a") ? "font-bold num" : "num"}>{[placeLabel(l.place), timeOrScore(l.time_sec, l.score)].filter(Boolean).join(" · ")}</p>)}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}
