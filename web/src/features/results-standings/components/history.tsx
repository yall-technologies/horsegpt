import Link from "next/link";
import {
  boardLabel, disciplines, incentivePayouts, wpraRiderSeasons, prcaRiderSeasons, prcaGapLabel, PRCA_EVENT, placeLabel, resultsFor, standings, standingsBoards,
  type Kind, type Payout, type ResultLine, type Src,
} from "../data/published-read";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { EntityLinkCard } from "@/components/entities/bits";
import { horseNameBySource } from "@/lib/data/entities";
import { ResultsTabs } from "./results-tabs";
import { MoneyCell } from "./money-cell";
import { SRC_LABEL, count, day, eventHref, historyHref, isRepeat, timeOrScore, usd } from "./format";
import { FIELD, LIST, NUM } from "../config/limits";
import { sortLines } from "../domain/record-depth";
import { RecordDepth, SortRow } from "./record-depth";
import { HorseMoreCard } from "./horse-more-card";
import { horseMore, resultsMore } from "../data/extras-read";
import { indexRuns, runFacts, runKey, safeSite, type RunMore } from "../domain/run-extras";

const LIMIT = 500;
const SHOW = 100;

export type Totals = { results: number; money: number; wins: number; bestTime: number | null; bestScore: number | null; repeats: number; years: { year: string; money: number; results: number }[] };

export function totalsOf(lines: ResultLine[]): Totals {
  const years = new Map<string, { money: number; results: number }>();
  let money = 0, wins = 0, repeats = 0, bestTime: number | null = null, bestScore: number | null = null;
  for (const l of lines) {
    if (l.money != null) money += l.money;
    if (isRepeat(l.money, l.source_label)) repeats++;
    if (l.place === "1") wins++;
    if (l.time_sec != null && l.time_sec > 0 && (bestTime == null || l.time_sec < bestTime)) bestTime = l.time_sec;
    if (l.score != null && (bestScore == null || l.score > bestScore)) bestScore = l.score;
    const y = l.event_date?.slice(0, FIELD.yearChars) ?? "Year not listed";
    const t = years.get(y) ?? { money: 0, results: 0 };
    t.results++;
    t.money += l.money ?? 0;
    years.set(y, t);
  }
  return { results: lines.length, money, wins, bestTime, bestScore, repeats, years: [...years].map(([year, t]) => ({ year, ...t })).sort((a, b) => b.year.localeCompare(a.year)) };
}

// Standings boards this horse or rider appears on, in the seasons they have results (#86 points and qualification).
async function boardsFor(kind: Kind, src: Src, ref: string, lines: ResultLine[]) {
  const b = await standingsBoards();
  if (!b.ok) return [];
  const years = new Set(lines.map((l) => Number(l.event_date?.slice(0, FIELD.yearChars))).filter((y) => y > NUM.firstYear));
  let names: Record<string, string> = {};
  let eqIds = new Set<string>();
  if (kind === "horse" && src === "equine") {
    const d = await disciplines();
    if (d.ok) {
      names = Object.fromEntries(d.data.map((x) => [x.id, x.name]));
      const mine = new Set(lines.map((l) => l.discipline?.toLowerCase()));
      eqIds = new Set(d.data.filter((x) => mine.has(x.name.toLowerCase())).map((x) => x.id));
    }
  }
  const fits = (board: string) =>
    kind === "horse" ? (src === "barrel" ? board === "barrel_horses" : src === "equine" && board.startsWith("eq_") && eqIds.has(board.slice("eq_".length)))
      : src === "prca" ? board.startsWith("prca_") : src === "barrel" && board === "wpra_barrels";
  const pairs = b.data.filter((x) => fits(x.board)).flatMap((x) => x.seasons.filter((s) => years.has(s)).map((s) => ({ board: x.board, season: s }))).slice(0, LIST.standingsPairs);
  const got = await Promise.all(pairs.map(async (p) => {
    const s = await standings(p.board, p.season);
    const row = s.ok ? s.data.find((r) => r.ref === ref && r.src === src) : undefined;
    return row ? { ...p, rank: row.rank, money: row.money, label: boardLabel(p.board, names) } : null;
  }));
  return got.filter((x) => x != null).sort((a, b) => b.season - a.season || a.rank - b.rank);
}

export async function ResultHistoryPage({ kind, src, refId: ref, showAll, nameHint, sort }: { kind: Kind; src: Src; refId: string; showAll: boolean; nameHint?: string; sort?: string }) {
  const r = await resultsFor(kind, src, ref, LIMIT);
  const back = <p><Link href="/results/find" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Find results</Link></p>;
  if (!r.ok) {
    return <div className="mx-auto grid max-w-[1000px] gap-4">{back}<ErrorState title={r.offline ? "Published results aren't connected yet" : "These results didn't load"} body={r.error} /></div>;
  }
  const lines = r.data;
  let name = (kind === "horse" ? lines.find((l) => l.horse)?.horse : lines.find((l) => l.rider)?.rider) ?? (nameHint?.trim().slice(0, FIELD.name) || ref);
  if (!lines.length) {
    // bare links (shared, typed, search engines) carry no ?n=: look the horse up in the entity index by its source key
    const known = nameHint?.trim() || (kind === "horse" ? await horseNameBySource(src, ref) : null);
    if (known && name === ref) name = known.slice(0, FIELD.name);
    return (
      <div className="mx-auto grid max-w-[1000px] gap-4">
        {back}
        <PageHeader title={name} sub={`${kind === "horse" ? "Horse" : "Rider"} · ${SRC_LABEL[src]}`} />
        <EmptyState icon="ribbon" title="No published results here yet"
          body={name !== ref ? `We hold season standings for ${name} but no single results from this source yet. See where they rank in Standings.` : "We don't hold any results under this name from this source. Try another spelling in Find results."}
          action={name !== ref ? { label: "See standings", href: "/standings" } : { label: "Find results", href: "/results/find" }} />
      </div>
    );
  }
  const t = totalsOf(lines);
  const sire = kind === "horse" ? lines.find((l) => l.sire)?.sire ?? null : null;
  const [boards, payouts, wpra, prca, extras, horse] = await Promise.all([
    boardsFor(kind, src, ref, lines),
    kind === "horse" ? incentivePayouts(name) : Promise.resolve(null),
    kind === "rider" && src === "barrel" ? wpraRiderSeasons(ref) : Promise.resolve(null),
    kind === "rider" && src === "prca" ? prcaRiderSeasons(ref) : Promise.resolve(null),
    resultsMore(kind, src, ref, LIMIT),
    kind === "horse" ? horseMore(src, ref) : Promise.resolve(null),
  ]);
  const runInfo = indexRuns(extras, (x) => x.event_ref);
  const prcaSeasons = prca?.ok ? prca.data.filter((s) => s.official != null) : [];
  const seasons = wpra?.ok ? wpra.data.filter((s) => s.money != null) : [];
  const sorted = sortLines(lines, sort);
  const shown = showAll ? sorted : sorted.slice(0, SHOW);
  const base = historyHref(kind, src, ref);
  return (
    <div className="mx-auto grid max-w-[1000px] gap-5">
      {back}
      <PageHeader title={name}
        sub={<>{kind === "horse" ? "Horse" : "Rider"} · {SRC_LABEL[src]}{sire ? <> · By <Link href={`/sires/${encodeURIComponent(sire)}`} className="underline">{sire}</Link></> : null}</>} />
      <ResultsTabs current="find" />
      <EntityLinkCard name={name} kind={kind === "horse" ? "horse" : "person"} />
      <Link className="link" href={`/results/compare?a=${encodeURIComponent(`${kind}:${src}:${ref}:${name}`)}`}>Compare with another {kind}</Link>

      <section aria-labelledby="tot-h" className="grid gap-3">
        <h2 id="tot-h" className="sr-only">Totals</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Figure label="Results" value={count(t.results)} note={lines.length >= LIMIT ? `Latest ${LIMIT} shown` : undefined} />
          <Figure label="Money counted" value={usd(t.money)} />
          <Figure label="Wins" value={count(t.wins)} />
          <Figure label={t.bestTime != null ? "Best time" : "Best score"} value={t.bestTime != null ? `${t.bestTime.toFixed(NUM.timeDecimals)} s` : t.bestScore != null ? String(t.bestScore) : "—"} />
        </div>
        <p className="text-[15px] text-muted">Money only counts results we hold; it&apos;s never called lifetime earnings.{t.repeats ? ` ${t.repeats} ${t.repeats === 1 ? "run is" : "runs are"} listed by two WPRA sources and counted once.` : ""}</p>
      </section>

      {kind === "horse" && <HorseMoreCard more={horse} />}
      {sire && !horse?.pedigree && (
        <Card tone="cream" className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Icon name="database" className="text-teal" />
          <p className="min-w-0 flex-1">Sire: <strong>{sire}</strong>. See how the sire&apos;s other offspring have done.</p>
          <Link href={`/sires/${encodeURIComponent(sire)}`} className="inline-flex min-h-12 items-center font-semibold underline">Sire page</Link>
        </Card>
      )}

      {seasons.length > 0 && (
        <section aria-labelledby="wpra-h" className="grid gap-2">
          <h2 id="wpra-h">WPRA world standings money</h2>
          <p className="text-[15px] text-muted">By WPRA season (Oct 1 to Sep 30, NFR money counts to the season it ends). Jackpots and side classes don&apos;t count.</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {seasons.map((s) => (
              <li key={s.season} className="rounded-[12px] border border-line bg-card px-3.5 py-2.5">
                <p className="text-[14.5px] font-semibold text-muted">{s.season} season{s.rank ? ` · #${s.rank}` : ""}</p>
                <p className="text-[18px] font-bold num">{usd(s.money ?? 0)}</p>
                <p className="text-[14px] text-muted">{s.official ? "WPRA official" : "Our count from WPRA results"}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {prcaSeasons.length > 0 && (
        <section aria-labelledby="prca-h" className="grid gap-2">
          <h2 id="prca-h">PRCA world standings money</h2>
          <p className="text-[15px] text-muted">The official PRCA total for each season, and beside it the PRCA rodeo results we hold for that season. PRCA counts some money its public results don&apos;t show, so the two can differ.</p>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {prcaSeasons.map((s) => (
              <li key={`${s.season}-${s.event_code}`} className="rounded-[12px] border border-line bg-card px-3.5 py-2.5" data-testid="prca-season">
                <p className="text-[14.5px] font-semibold text-muted">{s.season} season · {PRCA_EVENT[s.event_code] ?? s.event_code.toUpperCase()}{s.rank ? ` · #${s.rank}` : ""}</p>
                <p className="text-[18px] font-bold num">{usd(s.official ?? 0)}</p>
                <p className="text-[14px] text-muted">PRCA official</p>
                <p className="mt-1 text-[14.5px]">
                  {s.our_sum == null ? "Rodeo results we have: not added up yet" : <>Rodeo results we have: <strong className="num">{usd(s.our_sum)}</strong>{s.rodeos ? ` from ${count(s.rodeos)} ${s.rodeos === 1 ? "rodeo" : "rodeos"}` : ""}</>}
                </p>
                {s.our_sum != null && s.official != null && <p className="text-[14px] text-muted">{prcaGapLabel(s.official, s.our_sum, usd)}{s.inferred ? ` (includes ${usd(s.inferred)} estimated)` : ""}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="yr-h" className="grid gap-2">
        <h2 id="yr-h">{seasons.length > 0 || prcaSeasons.length > 0 ? "Money by calendar year (every source we hold)" : "Money by year"}</h2>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {t.years.map((y) => (
            <li key={y.year} className="rounded-[12px] border border-line bg-card px-3.5 py-2.5">
              <p className="text-[14.5px] font-semibold text-muted">{y.year}</p>
              <p className="text-[18px] font-bold num">{usd(y.money)}</p>
              <p className="text-[14px] text-muted num">{count(y.results)} {y.results === 1 ? "result" : "results"}</p>
            </li>
          ))}
        </ul>
      </section>

      {boards.length > 0 && (
        <section aria-labelledby="st-h" className="grid gap-2">
          <h2 id="st-h">Standings and qualifying</h2>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
            {boards.map((b) => (
              <li key={`${b.board}-${b.season}`}>
                <Link href={`/standings?board=${b.board}&season=${b.season}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-side md:px-5">
                  <span className="w-14 shrink-0 text-[20px] font-bold num">#{b.rank}</span>
                  <span className="min-w-0 flex-1"><span className="block font-semibold underline">{b.label.title}</span><span className="block text-[14.5px] text-muted">{b.season} season</span></span>
                  <span className="font-bold num">{b.money != null ? usd(b.money) : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {payouts && payouts.ok && payouts.data.length > 0 && <Payouts rows={payouts.data} />}

      <RecordDepth lines={lines} />

      <section aria-labelledby="all-h" className="grid gap-2">
        <h2 id="all-h">Every result{lines.length > SHOW && !showAll ? ` (latest ${SHOW} of ${count(lines.length)})` : ""}</h2>
        <SortRow base={base} current={sort ?? "date"} />
        <ol className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {shown.map((l, i) => <Line key={i} l={l} kind={kind} more={runInfo.get(runKey(l.event_ref, l))} />)}
        </ol>
        {lines.length > SHOW && !showAll && <p><Link href={`${base}?all=1${sort ? `&sort=${encodeURIComponent(sort)}` : ""}`} className="inline-flex min-h-12 items-center font-semibold underline">Show all {count(lines.length)} results</Link></p>}
      </section>
    </div>
  );
}

function Figure({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card className="grid content-start gap-1.5">
      <p className="text-[14.5px] font-semibold text-muted">{label}</p>
      <p className="text-[26px] font-bold leading-none tracking-[-0.02em] num">{value}</p>
      {note && <p className="text-[14px] text-muted">{note}</p>}
    </Card>
  );
}

function Line({ l, kind, more }: { l: ResultLine; kind: Kind; more?: RunMore }) {
  const ts = timeOrScore(l.time_sec, l.score);
  const other = kind === "horse" ? { name: l.rider, ref: l.rider_ref, k: "rider" as const, word: "Rider" } : { name: l.horse, ref: l.horse_ref, k: "horse" as const, word: "Horse" };
  const otherSrc = l.event_src ?? "barrel";
  return (
    <li className="grid grid-cols-[72px_1fr] gap-x-3 px-4 py-3 md:grid-cols-[88px_1fr_auto] md:px-5">
      <div className="row-span-2 self-start">
        <p className="text-[22px] font-bold leading-none num">{placeLabel(l.place)}</p>
        {ts && <p className="mt-1 text-[14px] text-muted num">{ts}</p>}
      </div>
      <div className="min-w-0">
        <p className="font-semibold long-text">
          {l.event_src && l.event_ref ? <Link href={eventHref(l.event_src, l.event_ref)} className="underline">{l.event_name ?? "Event"}</Link> : (l.event_name ?? "Event not named")}
        </p>
        <p className="text-[14.5px] text-muted">{[day(l.event_date), [l.city, l.state].filter(Boolean).join(", ") || null].filter(Boolean).join(" · ")}</p>
        <p className="text-[14.5px]">{[l.class_name !== l.event_name ? l.class_name : null, l.go_round ? `Go-round ${l.go_round}` : null, l.discipline && l.discipline !== l.class_name ? l.discipline : null].filter(Boolean).join(" · ")}</p>
        {other.name && (
          <p className="text-[14.5px]">{other.word}: {other.ref && !(otherSrc === "prca" && other.k === "horse")
            ? <Link href={historyHref(other.k, otherSrc, other.ref)} className="underline">{other.name}</Link> : other.name}</p>
        )}
        <RunExtra more={more} goShown={!!l.go_round} />
        <p className="mt-0.5 text-[14px] text-muted">
          Source: {l.source_url ? <a href={l.source_url} target="_blank" rel="noopener noreferrer" className="underline">{l.source_label ?? "Published results"}<span className="sr-only"> (opens a new tab)</span></a> : (l.source_label ?? "Published results")}
        </p>
      </div>
      <div className="col-start-2 mt-1 md:col-start-3 md:row-start-1 md:mt-0 md:text-right"><MoneyCell money={l.money} source={l.source_label} /></div>
    </li>
  );
}

function Payouts({ rows }: { rows: Payout[] }) {
  return (
    <section aria-labelledby="inc-h" className="grid gap-2">
      <h2 id="inc-h">Incentive and futurity payouts</h2>
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {rows.map((p, i) => (
          <li key={i} className="flex flex-wrap items-start gap-x-4 gap-y-1 px-4 py-3 md:px-5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{[p.program, p.year, p.event].filter(Boolean).join(" · ")}</p>
              <p className="text-[14.5px] text-muted">{[p.class_name, p.place ? placeLabel(p.place) : null, p.rider ? `Rider ${p.rider}` : null, p.time_or_score].filter(Boolean).join(" · ")}</p>
              {p.source_url && <p className="text-[14px]"><a href={p.source_url} target="_blank" rel="noopener noreferrer" className="underline">Source<span className="sr-only"> (opens a new tab)</span></a></p>}
            </div>
            <p className="font-bold num">{p.payout ?? "Payout not listed"}</p>
          </li>
        ))}
      </ul>
      <p className="text-[14.5px] text-muted">Incentive payouts are listed as the program publishes them and are not added to the money counted above.</p>
    </section>
  );
}

function RunExtra({ more, goShown }: { more?: RunMore; goShown: boolean }) {
  const facts = runFacts(more, goShown);
  const site = safeSite(more?.producer_website);
  if (!facts && !more?.producer) return null;
  return (
    <p className="text-[14.5px] long-text">{facts}{facts && more?.producer ? " · " : ""}
      {more?.producer && <>Producer: {site ? <a href={site} target="_blank" rel="noopener noreferrer" className="underline">{more.producer}<span className="sr-only"> (opens a new tab)</span></a> : more.producer}</>}</p>
  );
}
