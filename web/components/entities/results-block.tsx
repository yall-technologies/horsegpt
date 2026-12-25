import Link from "next/link";
import { placeLabel, type Kind } from "@/lib/data/results-read";
import type { ResultList } from "@/lib/data/result-lists";
import { listedUnder, sumMoney } from "@/lib/entity-core";
import { ErrorState } from "@core/ui/error-state";
import { SRC_LABEL, count, day, eventHref, historyHref, timeOrScore, usd } from "@/components/results/format";
import { Figure, Note } from "./bits";

const SHOW = 8;

// Published results for each source we hold under one horse or person, read by lib/data/result-lists.ts.
// Each source is its own block with its own totals: money is never added across sources (a run can be listed twice).
export function ResultsBlock({ kind, lists, names = [] }: { kind: Kind; lists: ResultList[]; names?: string[] }) {
  const refs = lists.map((l) => l.r);
  if (!refs.length) return <Note>No published results are linked to this {kind === "horse" ? "horse" : "person"} yet.</Note>;
  return (
    <div className="grid gap-4">
      {lists.map(({ r, res, count: both }) => {
        const href = historyHref(kind, r.src, r.ref);
        const under = listedUnder(r, refs, names);
        if (!res.ok) return <ErrorState key={`${r.src}-${r.ref}`} title={res.offline ? "Published results aren't connected yet" : "These results didn't load"} body={res.error} />;
        const lines = res.data;
        if (!lines.length) return <Note key={`${r.src}-${r.ref}`}><span>{SRC_LABEL[r.src]}</span>{under ? ` · ${under}` : ""}: <span>nothing under this name from this source.</span></Note>;
        const money = sumMoney(lines);
        return (
          <div key={`${r.src}-${r.ref}`} className="grid gap-2">
            <h3 className="text-[17px] long-text"><span>{SRC_LABEL[r.src] ?? r.src}</span>{under && <span className="font-normal text-muted"> · {under}</span>}</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Figure label="Runs" value={count(both.runs)} />
              <Figure label="Class results" value={count(both.class_results)} />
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
