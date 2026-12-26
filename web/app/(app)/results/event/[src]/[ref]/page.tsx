import type { Metadata } from "next";
import Link from "next/link";
import { eventExtra, eventPlacings, getEvent, isSrc, placeLabel, roundLabel, type Placing } from "@/lib/data/results-read";
import { eventPage } from "@/lib/data/event-pages";
import { classRules } from "@/lib/data/class-rules";
import { eventCounts } from "@/lib/data/event-counts";
import { DRAWN } from "@/lib/run-words";
import { divisionLabel, divisionOrder, fastestTime, neverRan, saysNoTime } from "@/lib/division-words";
import { sameRuns } from "@/lib/same-run";
import { ClassRules } from "@/components/results/class-rules";
import { EventPageDetails } from "@/components/results/event-page-details";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { EventDepth, FollowButton, RunLink, SharePage, ShowFavorites, linesWithVideo, runName } from "@features/results-standings/server";
import { ResultsTabs } from "@/components/results/results-tabs";
import { MoneyCell } from "@/components/results/money-cell";
import { SRC_LABEL, count, day, eventHref, historyHref, param, timeOrScore, usd } from "@/components/results/format";

export const metadata: Metadata = { title: "Event results" };

// Sources whose own published results don't list horses (checked on their results pages, Dec 16).
const NO_HORSES: Record<string, string> = {
  BBR: "Better Barrel Races results list the rider, hometown, time, points and money, but not the horse.",
  APRA: "APRA results list the contestant, not the horse.",
  "SportEntry (Elite Youth Rodeo Association)": "SportEntry results list the contestant, not the horse.",
};
const n = (v: string | number | null | undefined) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

// Above this many runs the page opens one class at a time, so a show with thousands still loads fast on a phone.
const LONG_SHOW = 1000;

// One published event: where and when, a summary, then every placing grouped by class, division and go-round.
export default async function EventResultsPage({ params, searchParams }: { params: Promise<{ src: string; ref: string }>; searchParams: Promise<{ class?: string }> }) {
  const { src, ref: raw } = await params;
  const ref = param(raw);
  const back = <p><Link href="/results/find" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Find results</Link></p>;
  if (!isSrc(src)) return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<EmptyState icon="flag" title="No event here" body="This link doesn't point to a results source we hold." /></div>;
  const [ev, pl, extra, own, rules, counted] = await Promise.all([getEvent(src, ref), eventPlacings(src, ref), eventExtra(src, ref), eventPage(src, ref), classRules(src, ref), eventCounts(src, ref)]);
  if (!ev.ok || !pl.ok) {
    const e = !ev.ok ? ev : !pl.ok ? pl : null;
    return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<ErrorState title={e?.offline ? "Published results aren't connected yet" : "This event didn't load"} body={e?.error} /></div>;
  }
  const head = ev.data;
  if (!head && !pl.data.length) {
    return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<EmptyState icon="flag" title="We don't hold this event" body="It may have been merged or renamed. Search for a horse or rider who ran there." action={{ label: "Find results", href: "/results/find" }} /></div>;
  }
  const found = new Map<string, Placing[]>();
  for (const p of pl.data) {
    const k = [p.class_name ?? "Class not named", divisionLabel(p.division), roundLabel(p.go_round)].filter(Boolean).join(" · ");
    found.set(k, [...(found.get(k) ?? []), p]);
  }
  const groups = new Map([...found].sort(([, a], [, b]) => divisionOrder(a[0]?.division) - divisionOrder(b[0]?.division)));
  for (const g of groups.values()) g.sort((a, b) => (a.place_n ?? 9999) - (b.place_n ?? 9999));
  const { runs, also } = sameRuns(pl.data);
  const picked = (await searchParams).class;
  const one = [...groups].find(([g]) => g === picked) ?? [...groups][0];
  const long = pl.data.length > LONG_SHOW && groups.size > 1;
  const shown = long && one ? [one] : [...groups];
  const filmed = await linesWithVideo(shown.flatMap(([, rows]) => rows), { src, ref });
  const det = extra?.details ?? null;
  const horseInfo = new Map((extra?.horses ?? []).map((h) => [h.horse_key, h]));
  const riderInfo = new Map((extra?.riders ?? []).map((r) => [r.rider_key, r]));
  const ptsKey = (rider: string, t: number | null) => `${rider}|${t == null ? "" : Number(t).toFixed(3)}`;
  const pointsOf = new Map((extra?.points ?? []).map((r) => [ptsKey(r.rider_key, r.time_sec), Number(r.points)]));
  const riders = new Set(pl.data.map((p) => (p.rider ?? p.rider_ref)?.toLowerCase()).filter(Boolean)).size;
  const horses = new Set(pl.data.map((p) => (p.horse ?? p.horse_ref)?.toLowerCase()).filter(Boolean)).size;
  const paid = pl.data.reduce((a, p) => a + (p.money ?? 0), 0);
  const timed = counted.timed; // a roping on the same weekend is quicker than any barrel run
  const fastest = fastestTime(timed ? pl.data.filter((p) => timed.includes(p.class_name ?? "")) : pl.data);
  const figures: [string, number][] = counted.figures.length ? counted.figures : [["Runs", runs], ["Class results", pl.data.length]];
  const lines = figures[0]?.[0] === DRAWN ? "lines" : "runs"; // a running order: nobody has run yet
  const facts: [string, string][] = [
    ["Classes", count(n(det?.num_classes) ?? groups.size)],
    ...figures.map(([k, v]) => [k, count(v)] as [string, string]),
    ...(n(det?.total_entries) ? [["Entries", count(n(det?.total_entries)!)] as [string, string]] : []),
    ["Riders", count(riders)],
    ["Horses", horses ? count(horses) : "Not listed"],
    ["Paid out", usd(n(det?.total_paid_out) ?? head?.money ?? paid)],
    ...(fastest != null ? [["Fastest time", `${fastest.toFixed(3)} s`] as [string, string]] : []),
    ...(n(det?.added_money) ? [["Added money", usd(n(det?.added_money)!)] as [string, string]] : []),
    ...(det?.entry_fee ? [["Entry fee", det.entry_fee] as [string, string]] : []),
  ];
  const more: [string, string][] = ([
    ["Association", det?.association], ["Arena", det?.arena && det.arena !== det?.venue ? det.arena : null],
    ["Address", det?.venue_address],
  ] as [string, string | null | undefined][]).filter((x): x is [string, string] => !!x[1]);
  const town = [head?.city ?? det?.city, head?.state ?? det?.state].filter(Boolean).join(", ") || null;
  const page = own ?? { producer: null, stock_contractor: null, venue: null, address: null, end_date: null, details: [], files: [], source_url: null, pulled_at: null };
  const noHorses = !horses && extra?.platform ? NO_HORSES[extra.platform] : undefined;
  const when = head?.start_date ? (head.end_date && head.end_date !== head.start_date ? `${day(head.start_date)} to ${day(head.end_date)}` : day(head.start_date)) : "Dates not listed";
  const where = [head?.venue ?? det?.venue, head?.city ?? det?.city, head?.state ?? det?.state].filter(Boolean).join(", ");
  const unnamed = !head?.name || / event$/.test(head.name);
  const title = (unnamed && det?.name) || head?.name || `Event ${ref}`;
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {back}
      <PageHeader title={title}
        sub={<>{[when, where || null, head?.discipline ?? null, SRC_LABEL[src]].filter(Boolean).join(" · ")}
          {head?.source_url && <> · <a href={head.source_url} target="_blank" rel="noopener noreferrer" className="underline">Source<span className="sr-only"> (opens a new tab)</span></a></>}</>} />
      <ResultsTabs current="find" />
      <div className="flex flex-wrap items-start gap-2"><FollowButton side={{ kind: "event", src, ref }} name={title} /><SharePage path={eventHref(src, ref)} what={title} /></div>
      {pl.data.length > 0 && (
        <section aria-labelledby="ev-sum" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
          <h2 id="ev-sum" className="text-[19px]">About this event</h2>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
            {facts.map(([k, v]) => (
              <div key={k}><dt className="text-[14px] text-muted">{k}</dt><dd className="text-[18px] font-semibold num">{v}</dd></div>
            ))}
          </dl>
          {more.length > 0 && (
            <dl className="grid gap-2 text-[15.5px]">
              {more.map(([k, v]) => <div key={k} className="flex flex-wrap gap-x-2"><dt className="text-muted">{k}:</dt><dd className="long-text">{v}</dd></div>)}
            </dl>
          )}
          {groups.size > 1 && (
            <ul className="grid gap-1 text-[15px]">
              {long && <li className="text-muted">{count(figures.find(([k]) => k === "Runs" || k === DRAWN)?.[1] ?? runs)} {lines}. Pick a class to see all of its {lines}.</li>}
              {[...groups].map(([g, rows]) => {
                const win = rows.find((r) => r.place_n === 1);
                const word = neverRan(rows[0]?.division) ? "lines" : lines;
                const pot = rows.reduce((a, r) => a + (r.money ?? 0), 0);
                const name = long
                  ? <Link href={`?class=${encodeURIComponent(g)}#runs`} aria-current={one?.[0] === g ? "true" : undefined} className="inline-flex min-h-12 items-center font-semibold underline">{g}</Link>
                  : <span className="font-semibold">{g}</span>;
                return <li key={g} className="long-text">{name}: {rows.length} {word.slice(0, rows.length === 1 ? -1 : undefined)}{pot ? ` · ${usd(pot)} paid` : ""}{win ? ` · won by ${win.rider ?? win.horse}${win.horse && win.rider ? ` on ${win.horse}` : ""}${win.time_sec ? ` (${win.time_sec.toFixed(3)} s)` : ""}` : ""}</li>;
              })}
            </ul>
          )}
          {noHorses && <p className="text-[14.5px] text-muted">{noHorses} Horses show here when the same run is posted with a horse by another source we hold.</p>}
          {det?.source_url && det.source_url !== head?.source_url && (
            <p className="text-[14.5px]"><a href={det.source_url} target="_blank" rel="noopener noreferrer" className="underline">Event page at the source<span className="sr-only"> (opens a new tab)</span></a></p>
          )}
        </section>
      )}
      <EventPageDetails page={{ ...page, producer: page.producer ?? det?.producer ?? null, venue: page.venue ?? head?.venue ?? det?.venue ?? null }} town={town} />
      <ShowFavorites src={src} refId={ref} lines={pl.data} />
      <EventDepth groups={shown} lines={long ? pl.data.filter((p) => p.class_name === one?.[1][0]?.class_name) : pl.data} />
      {!pl.data.length ? (
        <EmptyState icon="ribbon" title="No placings listed yet" body="We know about this event but don't hold its placings yet." />
      ) : (
        shown.map(([g, rows], gi) => (
          <section key={g} id={gi ? undefined : "runs"} aria-labelledby={`g-${gi}`} className="grid gap-2">
            <h2 id={`g-${gi}`} className="text-[19px] long-text">{g} <span className="text-[15px] font-normal text-muted">({rows.length})</span></h2>
            {saysNoTime(rows[0]?.division) && rows.some((p) => p.time_sec != null) && (
              <p className="text-[14.5px] text-muted">The source marks these as no time. Any time shown is only what the clock read, so it doesn&apos;t count.</p>
            )}
            <ClassRules of={rules.get(rows[0]?.class_name ?? "")} />
            <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {rows.map((p, i) => {
                const pts = p.rider_ref ? pointsOf.get(ptsKey(p.rider_ref, p.time_sec)) : undefined;
                const run = runName(p, { src, ref });
                const ts = [timeOrScore(p.time_sec, p.score), pts != null && !Number.isNaN(pts) ? `${pts} pts` : ""].filter(Boolean).join(" · ");
                return (
                  <li key={i} className="grid grid-cols-[56px_1fr_auto] items-start gap-x-3 px-4 py-3 md:px-5">
                    <p className="text-[20px] font-bold leading-tight num">{p.place_n == null && neverRan(p.division) ? "Out" : placeLabel(p.place)}</p>
                    <div className="min-w-0">
                      <p className="font-semibold long-text">{p.horse ? (p.horse_ref ? <Link href={historyHref("horse", src, p.horse_ref, p.horse)} className="underline">{p.horse}</Link> : p.horse) : "Horse not named"}</p>
                      {(() => {
                        const h = p.horse_ref ? horseInfo.get(p.horse_ref) : undefined;
                        const line = h && [h.sire && `by ${h.sire}`, h.dam && `out of ${h.dam}`, h.dam_sire && `(${h.dam_sire})`].filter(Boolean).join(" ");
                        const who = h && [h.owner && `Owner: ${h.owner}`, h.breeder && `Breeder: ${h.breeder}`, h.reg_no && `Reg. ${h.reg_no}`].filter(Boolean).join(" · ");
                        return <>{line && <p className="text-[14.5px] long-text">{line}</p>}{who && <p className="text-[14px] text-muted long-text">{who}</p>}</>;
                      })()}
                      {p.rider && <p className="text-[14.5px]">Rider: {p.rider_ref ? <Link href={historyHref("rider", src, p.rider_ref, p.rider)} className="underline">{p.rider}</Link> : p.rider}
                        {p.rider_ref && riderInfo.get(p.rider_ref)?.hometown ? <span className="text-muted"> · {riderInfo.get(p.rider_ref)!.hometown}</span> : null}</p>}
                      {also.has(p) && <p className="text-[14px] text-muted long-text">The same run also counted in {also.get(p)!.join(", ")}</p>}
                      {run && <p className="text-[14px]"><RunLink run={run} video={filmed.has(p)} /></p>}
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
