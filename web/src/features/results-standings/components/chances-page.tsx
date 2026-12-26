import Link from "next/link";
import { Field, Select, TextInput } from "@/components/care/fields";
import { count, day, eventHref, historyHref, timeOrScore } from "@/components/results/format";
import { ResultsTabs } from "@/components/results/results-tabs";
import { allResultsFor } from "@/lib/data/event-pages";
import { searchEvents } from "@/lib/data/events";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { Button } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { UPCOMING_LOOKED } from "../config/limits";
import { chanceRows, type ChanceRows } from "../data/chance-rows";
import { myLists } from "../data/my-lists";
import { resultNumbers } from "../data/numbers";
import { myTimes } from "../domain/chance";
import { readSide, sideText, type Side } from "../domain/compare-side";
import type { RecordLine } from "../domain/lines";
import { chanceHref, readAt, type At } from "../domain/show-ref";
import { NameSearch } from "./name-search";

const SPORT = "Barrel racing";
const words = (n: number) => `${Math.round(n * 100)}%`;
const Frame = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto grid max-w-[1000px] gap-5">
    <PageHeader title="Chance of a check" sub="How often these times would have won a check at past barrel races. A look back, never a promise." />
    <ResultsTabs current="chances" />
    {children}
  </div>
);

type Who = { name: string; lines: RecordLine[]; href: string | null };
async function who(side: Side | null): Promise<Who | "error" | null> {
  if (!side) {
    const mine = await myLists();
    return mine.state === "error" ? "error" : mine.state === "ok" ? { name: "My runs", lines: mine.lines, href: "/results/season" } : null;
  }
  const got = await allResultsFor(side.kind, side.src, side.ref);
  if (!got.ok) return "error";
  return { name: (side.kind === "horse" ? got.data[0]?.horse : got.data[0]?.rider) ?? side.ref, lines: got.data, href: historyHref(side.kind, side.src, side.ref) };
}

function Shows({ at, got }: { at: At; got: ChanceRows }) {
  if (!got.rows.length) return <EmptyState icon="flag" title="No past checks to go by here" body="We don't hold a barrel race with paid times under this name. Check the spelling, or try the producer." />;
  return (
    <section aria-labelledby="ch-h" className="grid gap-2">
      <h2 id="ch-h" className="long-text">{at.name}</h2>
      {got.all !== null && <p className="text-[17px]"><strong className="text-[26px] num" data-testid="chance-all">{words(got.all)}</strong> <span>of these times would have won a check at the latest shows here.</span></p>}
      <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
        {got.rows.map(({ show, chance: c }) => (
          <li key={show.ref} className="grid gap-1 px-4 py-3 md:px-5">
            <Link href={eventHref(show.src, show.ref)} className="inline-flex min-h-11 items-center font-semibold underline long-text">{show.name}, {day(show.start_date)}</Link>
            <p className="text-[15.5px] num">{c.class_name}: <strong>{count(c.hits)} / {count(c.of)}</strong></p>
            <p className="text-[14.5px] text-muted num"><span>Times that got a check:</span> {c.windows.map((w) => (w.from === w.to ? timeOrScore(w.from, null) : `${timeOrScore(w.from, null)} to ${timeOrScore(w.to, null)}`)).join(", ")}</p>
          </li>
        ))}
      </ul>
      <p className="text-[15px] text-muted">Goes by each show&apos;s biggest class. Ground, weather and pattern size change times, so a run from another arena can be slower or faster here.</p>
    </section>
  );
}

/** Shows coming up at arenas where we hold past results, the best chance first. */
async function Upcoming({ a, times, most }: { a: string | undefined; times: number[]; most: number }) {
  const next = await searchEvents({ from: todayIn(await getTz()), limit: UPCOMING_LOOKED });
  if (next.failed) return <ErrorState title="Upcoming shows didn't load" body="Try again in a minute." />;
  const held = await Promise.all(next.rows.filter((e) => e.venue).map(async (e) => ({ e, got: await chanceRows({ what: "venue", name: e.venue! }, times, most) })));
  const rows = held.flatMap(({ e, got }) => (got?.all != null ? [{ e, all: got.all }] : [])).sort((x, y) => y.all - x.all);
  return (
    <section aria-labelledby="up-h" className="grid gap-2">
      <h2 id="up-h">Where to enter next</h2>
      {!rows.length ? <p className="rounded-[16px] border border-line bg-card p-4"><span>None of the next shows is at an arena we hold past checks for.</span> <Link href="/events" className="underline">See every show</Link></p> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="enter-next">
          {rows.map(({ e, all }) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-4 px-4 py-3 md:px-5">
              <span className="min-w-0 flex-1"><Link href={`/events/${e.slug}`} className="inline-flex min-h-11 items-center font-semibold underline long-text">{e.name}</Link>
                <span className="block text-[14.5px] text-muted">{[day(e.starts_on), e.venue].join(" · ")}</span></span>
              <Link href={chanceHref({ a, at: { what: "venue", name: e.venue! } })} className="inline-flex min-h-11 items-center font-bold underline num">{words(all)}</Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export async function ChancesPage({ searchParams }: { searchParams: Promise<{ a?: string; at?: string; what?: string; name?: string; q?: string }> }) {
  const p = await searchParams;
  const side = readSide(p.a);
  const at = readAt(p.at) ?? readAt(p.name ? `${p.what}:${p.name}` : undefined);
  const [open, n, me] = await Promise.all([readLiveFlag("results_chances"), resultNumbers(["results_past_shows", "results_chance_runs", "results_chance_least"]), who(side)]);
  if (!open) return <Frame><EmptyState icon="gauge" title="This is switched off right now" body="Your results are all still here." action={{ label: "My results", href: "/results" }} /></Frame>;
  if (!n || me === "error") return <Frame><ErrorState title="This didn't load" body="Try again in a minute." /></Frame>;
  const search = <NameSearch q={(p.q ?? "").trim()} label={me ? "Look at another horse or rider" : "Which horse or rider?"} extra={p.at ? { at: p.at } : undefined} href={(s) => chanceHref({ a: sideText(s), at: at ?? undefined })} />;
  if (!me) return <Frame>{search}</Frame>;
  const times = myTimes(me.lines, SPORT, n.results_chance_runs);
  const enough = times.length >= n.results_chance_least;
  const got = enough && at ? await chanceRows(at, times, n.results_past_shows) : null;
  return (
    <Frame>
      <p className="text-[17px]">{me.href ? <Link href={me.href} className="font-semibold underline long-text">{me.name}</Link> : me.name} · <span>timed barrel runs used:</span> <strong className="num">{times.length}</strong></p>
      {!enough ? <EmptyState icon="gauge" title="Not enough runs to go by" body="A chance needs more timed barrel runs than we hold for this name." /> : (
        <>
          <form method="get" aria-label="Pick an arena or producer" className="grid items-end gap-3 rounded-[16px] border border-line bg-card p-4 md:grid-cols-[1fr_2fr_auto]">
            {p.a && <input type="hidden" name="a" value={p.a} />}
            <Field label="Look by" htmlFor="ch-what"><Select id="ch-what" name="what" defaultValue={at?.what ?? "venue"}><option value="venue">Arena</option><option value="producer">Producer</option></Select></Field>
            <Field label="Name" htmlFor="ch-name"><TextInput id="ch-name" name="name" defaultValue={at?.name ?? ""} required autoComplete="off" /></Field>
            <Button type="submit" variant="primary">Look back</Button>
          </form>
          {at && (got ? <Shows at={at} got={got} /> : <ErrorState title="The past shows didn't load" body="Try again in a minute." />)}
          {!at && <Upcoming a={p.a} times={times} most={n.results_past_shows} />}
        </>
      )}
      {search}
    </Frame>
  );
}
