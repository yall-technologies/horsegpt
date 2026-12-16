import Link from "next/link";
import { resultsFor, placeLabel, type Kind } from "@/lib/data/results-read";
import { sumMoney, type ResultRef } from "@/lib/entity-core";
import { ErrorState } from "@/components/ui/error-state";
import { SRC_LABEL, count, day, eventHref, historyHref, timeOrScore, usd } from "@/components/results/format";
import { Figure, Note } from "./bits";

const SHOW = 8;

// Published results for each source we hold under one horse or person, read with the existing results lookup.
// Each source is its own block with its own totals: money is never added across sources (a run can be listed twice).
export async function ResultsBlock({ kind, refs }: { kind: Kind; refs: ResultRef[] }) {
  if (!refs.length) return <Note>No published results are linked to this {kind === "horse" ? "horse" : "person"} yet.</Note>;
  const got = await Promise.all(refs.map(async (r) => ({ r, res: await resultsFor(kind, r.src, r.ref, 300) })));
  return (
    <div className="grid gap-4">
      {got.map(({ r, res }) => {
        const href = historyHref(kind, r.src, r.ref);
        if (!res.ok) return <ErrorState key={`${r.src}-${r.ref}`} title={res.offline ? "Published results aren't connected yet" : "These results didn't load"} body={res.error} />;
        const lines = res.data;
        if (!lines.length) return <Note key={`${r.src}-${r.ref}`}>{SRC_LABEL[r.src]}: nothing under this name from this source.</Note>;
        const money = sumMoney(lines);
        return (
          <div key={`${r.src}-${r.ref}`} className="grid gap-2">
            <h3 className="text-[17px]">{SRC_LABEL[r.src] ?? r.src}</h3>
            <div className="grid grid-cols-2 gap-3">
              <Figure label="Results" value={count(lines.length)} note={lines.length >= 300 ? "Latest 300 counted" : undefined} />
              <Figure label="Money counted" value={money != null ? usd(money) : "None listed"} />
            </div>
            <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {lines.slice(0, SHOW).map((l, i) => (
                <li key={i} className="grid gap-0.5 px-4 py-3 md:grid-cols-[1fr_auto] md:items-center md:px-5">
                  <span className="min-w-0">
                    {l.event_src && l.event_ref
                      ? <Link href={eventHref(l.event_src, l.event_ref)} className="font-semibold underline long-text">{l.event_name ?? "Event"}</Link>
                      : <span className="font-semibold long-text">{l.event_name ?? "Event"}</span>}
                    <span className="block text-[14.5px] text-muted">{[day(l.event_date), l.class_name, kind === "rider" ? l.horse : l.rider, timeOrScore(l.time_sec, l.score)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex items-center gap-3 md:justify-end">
                    <span className="font-semibold">{placeLabel(l.place)}</span>
                    <span className="num">{l.money != null ? usd(l.money) : ""}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-[15px]"><Link href={href} className="inline-flex min-h-12 items-center font-semibold underline">See all {count(lines.length)} results and sources</Link></p>
          </div>
        );
      })}
    </div>
  );
}
