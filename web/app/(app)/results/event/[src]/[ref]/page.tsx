import type { Metadata } from "next";
import Link from "next/link";
import { eventPlacings, getEvent, isSrc, placeLabel, type Placing } from "@/lib/data/results-read";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { ResultsTabs } from "@/components/results/results-tabs";
import { MoneyCell } from "@/components/results/money-cell";
import { SRC_LABEL, count, day, historyHref, param, timeOrScore, usd } from "@/components/results/format";

export const metadata: Metadata = { title: "Event results" };

// One published event: where and when, then every placing grouped by class and go-round.
export default async function EventResultsPage({ params }: { params: Promise<{ src: string; ref: string }> }) {
  const { src, ref: raw } = await params;
  const ref = param(raw);
  const back = <p><Link href="/results/find" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Find results</Link></p>;
  if (!isSrc(src)) return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<EmptyState icon="flag" title="No event here" body="This link doesn't point to a results source we hold." /></div>;
  const [ev, pl] = await Promise.all([getEvent(src, ref), eventPlacings(src, ref)]);
  if (!ev.ok || !pl.ok) {
    const e = !ev.ok ? ev : !pl.ok ? pl : null;
    return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<ErrorState title={e?.offline ? "Published results aren't connected yet" : "This event didn't load"} body={e?.error} /></div>;
  }
  const head = ev.data;
  if (!head && !pl.data.length) {
    return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<EmptyState icon="flag" title="We don't hold this event" body="It may have been merged or renamed. Search for a horse or rider who ran there." action={{ label: "Find results", href: "/results/find" }} /></div>;
  }
  const groups = new Map<string, Placing[]>();
  for (const p of pl.data) {
    const k = [p.class_name ?? "Class not named", p.go_round ? `Go-round ${p.go_round}` : null].filter(Boolean).join(" · ");
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  for (const g of groups.values()) g.sort((a, b) => (a.place_n ?? 9999) - (b.place_n ?? 9999));
  const when = head?.start_date ? (head.end_date && head.end_date !== head.start_date ? `${day(head.start_date)} to ${day(head.end_date)}` : day(head.start_date)) : "Dates not listed";
  const where = [head?.venue, head?.city, head?.state].filter(Boolean).join(", ");
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {back}
      <PageHeader title={head?.name ?? `Event ${ref}`}
        sub={<>{[when, where || null, head?.discipline ?? null, SRC_LABEL[src]].filter(Boolean).join(" · ")}
          {head?.source_url && <> · <a href={head.source_url} target="_blank" rel="noopener noreferrer" className="underline">Source<span className="sr-only"> (opens a new tab)</span></a></>}</>} />
      <ResultsTabs current="find" />
      {head && (head.results != null || head.money != null) && (
        <p className="text-[15.5px] num">{head.results != null ? `${count(head.results)} results` : ""}{head.results != null && head.money ? " · " : ""}{head.money ? `${usd(head.money)} paid in results we hold` : ""}</p>
      )}
      {!pl.data.length ? (
        <EmptyState icon="ribbon" title="No placings listed yet" body="We know about this event but don't hold its placings yet." />
      ) : (
        [...groups].map(([g, rows], gi) => (
          <section key={g} aria-labelledby={`g-${gi}`} className="grid gap-2">
            <h2 id={`g-${gi}`} className="text-[19px] long-text">{g} <span className="text-[15px] font-normal text-muted">({rows.length})</span></h2>
            <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {rows.map((p, i) => {
                const ts = timeOrScore(p.time_sec, p.score);
                return (
                  <li key={i} className="grid grid-cols-[56px_1fr_auto] items-start gap-x-3 px-4 py-3 md:px-5">
                    <p className="text-[20px] font-bold leading-tight num">{placeLabel(p.place)}</p>
                    <div className="min-w-0">
                      <p className="font-semibold long-text">{p.horse ? (p.horse_ref ? <Link href={historyHref("horse", src, p.horse_ref, p.horse)} className="underline">{p.horse}</Link> : p.horse) : "Horse not listed"}</p>
                      {p.rider && <p className="text-[14.5px]">Rider: {p.rider_ref ? <Link href={historyHref("rider", src, p.rider_ref, p.rider)} className="underline">{p.rider}</Link> : p.rider}</p>}
                      {(ts || p.source_url) && (
                        <p className="text-[14px] text-muted">{ts}{ts && p.source_url ? " · " : ""}
                          {p.source_url && <a href={p.source_url} target="_blank" rel="noopener noreferrer" className="underline">Source<span className="sr-only"> (opens a new tab)</span></a>}</p>
                      )}
                    </div>
                    <div className="text-right"><MoneyCell money={p.money} source={null} /></div>
                  </li>
                );
              })}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}
