import type { Metadata } from "next";
import Link from "next/link";
import { eventExtra, eventPlacings, getEvent, isSrc, placeLabel, type Placing } from "../data/published-read";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { ResultsTabs } from "../components/results-tabs";
import { MoneyCell } from "../components/money-cell";
import { SRC_LABEL, count, day, historyHref, param, timeOrScore, usd } from "../components/format";
import { NUM } from "../config/limits";
import { eventMore } from "../data/extras-read";
import { feeList, indexRuns, runFacts, runKey, safeSite } from "../domain/run-extras";

export const eventResultsMetadata: Metadata = { title: "Event results" };

// Sources whose own published results don't list horses (checked on their results pages, Dec 16).
const NO_HORSES: Record<string, string> = {
  BBR: "Better Barrel Races results list the rider, hometown, time, points and money, but not the horse.",
  APRA: "APRA results list the contestant, not the horse.",
  "SportEntry (Elite Youth Rodeo Association)": "SportEntry results list the contestant, not the horse.",
};
const n = (v: string | number | null | undefined) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

// One published event: where and when, a summary, then every placing grouped by class and go-round.
export async function EventResultsPage({ params }: { params: Promise<{ src: string; ref: string }> }) {
  const { src, ref: raw } = await params;
  const ref = param(raw);
  const back = <p><Link href="/results/find" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Find results</Link></p>;
  if (!isSrc(src)) return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<EmptyState icon="flag" title="No event here" body="This link doesn't point to a results source we hold." /></div>;
  const [ev, pl, extra, plus] = await Promise.all([getEvent(src, ref), eventPlacings(src, ref), eventExtra(src, ref), eventMore(src, ref)]);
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
  for (const g of groups.values()) g.sort((a, b) => (a.place_n ?? NUM.lastPlace) - (b.place_n ?? NUM.lastPlace));
  const det = extra?.details ?? null;
  const d2 = plus?.details ?? null;
  const site = safeSite(d2?.producer_website);
  const fee = feeList(det?.entry_fee ?? d2?.entry_fee);
  const runInfo = indexRuns((plus?.runs ?? []).map((r) => ({ ...r, horse_ref: r.horse_key, rider_ref: r.rider_key })), () => null);
  const horseInfo = new Map((extra?.horses ?? []).map((h) => [h.horse_key, h]));
  const riderInfo = new Map((extra?.riders ?? []).map((r) => [r.rider_key, r]));
  const ptsKey = (rider: string, t: number | null) => `${rider}|${t == null ? "" : Number(t).toFixed(NUM.timeDecimals)}`;
  const pointsOf = new Map((extra?.points ?? []).map((r) => [ptsKey(r.rider_key, r.time_sec), Number(r.points)]));
  const riders = new Set(pl.data.map((p) => (p.rider ?? p.rider_ref)?.toLowerCase()).filter(Boolean)).size;
  const horses = new Set(pl.data.map((p) => (p.horse ?? p.horse_ref)?.toLowerCase()).filter(Boolean)).size;
  const paid = pl.data.reduce((a, p) => a + (p.money ?? 0), 0);
  const fastest = pl.data.reduce<number | null>((a, p) => (p.time_sec != null && p.time_sec > 0 && (a == null || p.time_sec < a) ? p.time_sec : a), null);
  const facts: [string, string][] = [
    ["Classes", count(n(det?.num_classes) ?? groups.size)],
    ["Runs", count(n(det?.total_entries) ?? pl.data.length)],
    ["Riders", count(riders)],
    ["Horses", horses ? count(horses) : "Not listed"],
    ["Paid out", usd(n(det?.total_paid_out) ?? head?.money ?? paid)],
    ...(fastest != null ? [["Fastest time", `${fastest.toFixed(NUM.timeDecimals)} s`] as [string, string]] : []),
    ...(n(det?.added_money ?? d2?.added_money) ? [["Added money", usd(n(det?.added_money ?? d2?.added_money)!)] as [string, string]] : []),
    ...(fee ? [["Entry fee", typeof fee === "string" ? fee : fee.map(usd).join(", ")] as [string, string]] : []),
  ];
  const more: [string, string][] = ([
    ["Producer", det?.producer ?? d2?.producer], ["Association", det?.association], ["Arena", det?.arena && det.arena !== det?.venue ? det.arena : null],
    ["Address", det?.venue_address ?? ([d2?.venue, d2?.city, d2?.state].filter(Boolean).join(", ") || null)],
  ] as [string, string | null | undefined][]).filter((x): x is [string, string] => !!x[1]);
  const noHorses = !horses && extra?.platform ? NO_HORSES[extra.platform] : undefined;
  const start = head?.start_date ?? d2?.start_date ?? null;
  const end = head?.end_date ?? d2?.end_date ?? null;
  const when = start ? (end && end !== start ? `${day(start)} to ${day(end)}` : day(start)) : "Dates not listed";
  const where = [head?.venue ?? det?.venue ?? d2?.venue, head?.city ?? det?.city ?? d2?.city, head?.state ?? det?.state ?? d2?.state].filter(Boolean).join(", ");
  const unnamed = !head?.name || / event$/.test(head.name);
  const title = (unnamed && (det?.name ?? d2?.name)) || head?.name || `Event ${ref}`;
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {back}
      <PageHeader title={title}
        sub={<>{[when, where || null, head?.discipline ?? null, SRC_LABEL[src]].filter(Boolean).join(" · ")}
          {head?.source_url && <> · <a href={head.source_url} target="_blank" rel="noopener noreferrer" className="underline">Source<span className="sr-only"> (opens a new tab)</span></a></>}</>} />
      <ResultsTabs current="find" />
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
          {site && (
            <p className="text-[15.5px]"><span className="text-muted">Producer website: </span>
              <a href={site} target="_blank" rel="noopener noreferrer" className="underline long-text">{new URL(site).hostname}<span className="sr-only"> (opens a new tab)</span></a></p>
          )}
          {groups.size > 1 && (
            <ul className="grid gap-1 text-[15px]">
              {[...groups].map(([g, rows]) => {
                const win = rows.find((r) => r.place_n === 1);
                const pot = rows.reduce((a, r) => a + (r.money ?? 0), 0);
                return <li key={g} className="long-text"><span className="font-semibold">{g}</span>: {rows.length} runs{pot ? ` · ${usd(pot)} paid` : ""}{win ? ` · won by ${win.rider ?? win.horse}${win.horse && win.rider ? ` on ${win.horse}` : ""}${win.time_sec ? ` (${win.time_sec.toFixed(NUM.timeDecimals)} s)` : ""}` : ""}</li>;
              })}
            </ul>
          )}
          {noHorses && <p className="text-[14.5px] text-muted">{noHorses} Horses show here when the same run is posted with a horse by another source we hold.</p>}
          {det?.source_url && det.source_url !== head?.source_url && (
            <p className="text-[14.5px]"><a href={det.source_url} target="_blank" rel="noopener noreferrer" className="underline">Event page at the source<span className="sr-only"> (opens a new tab)</span></a></p>
          )}
        </section>
      )}
      {!pl.data.length ? (
        <EmptyState icon="ribbon" title="No placings listed yet" body="We know about this event but don't hold its placings yet." />
      ) : (
        [...groups].map(([g, rows], gi) => (
          <section key={g} aria-labelledby={`g-${gi}`} className="grid gap-2">
            <h2 id={`g-${gi}`} className="text-[19px] long-text">{g} <span className="text-[15px] font-normal text-muted">({rows.length})</span></h2>
            <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
              {rows.map((p, i) => {
                const pts = p.rider_ref ? pointsOf.get(ptsKey(p.rider_ref, p.time_sec)) : undefined;
                const facts = runFacts(runInfo.get(runKey(null, p)), !!p.go_round);
                const ts = [timeOrScore(p.time_sec, p.score), pts != null && !Number.isNaN(pts) ? `${pts} pts` : "", facts].filter(Boolean).join(" · ");
                return (
                  <li key={i} className="grid grid-cols-[56px_1fr_auto] items-start gap-x-3 px-4 py-3 md:px-5">
                    <p className="text-[20px] font-bold leading-tight num">{placeLabel(p.place)}</p>
                    <div className="min-w-0">
                      <p className="font-semibold long-text">{p.horse ? (p.horse_ref ? <Link href={historyHref("horse", src, p.horse_ref, p.horse)} className="underline">{p.horse}</Link> : p.horse) : "Horse not listed"}</p>
                      {(() => {
                        const h = p.horse_ref ? horseInfo.get(p.horse_ref) : undefined;
                        const line = h && [h.sire && `by ${h.sire}`, h.dam && `out of ${h.dam}`, h.dam_sire && `(${h.dam_sire})`].filter(Boolean).join(" ");
                        const who = h && [h.owner && `Owner: ${h.owner}`, h.breeder && `Breeder: ${h.breeder}`, h.reg_no && `Reg. ${h.reg_no}`].filter(Boolean).join(" · ");
                        return <>{line && <p className="text-[14.5px] long-text">{line}</p>}{who && <p className="text-[14px] text-muted long-text">{who}</p>}</>;
                      })()}
                      {p.rider && <p className="text-[14.5px]">Rider: {p.rider_ref ? <Link href={historyHref("rider", src, p.rider_ref, p.rider)} className="underline">{p.rider}</Link> : p.rider}
                        {p.rider_ref && riderInfo.get(p.rider_ref)?.hometown ? <span className="text-muted"> · {riderInfo.get(p.rider_ref)!.hometown}</span> : null}</p>}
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
