import type { Metadata } from "next";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { liveText } from "@core/policy/live";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { todayIn } from "@/lib/care-dates";
import { myHorses } from "@/lib/data/events";
import { horseLabel, money } from "@/lib/events-core";
import { MAP_MAX, YEAR_DIGITS } from "../config/finder";
import { findEvents } from "../data/find";
import { myRecord, type OutsideEntry } from "../data/my-entries";
import { clashes } from "../domain/days";
import { byShow, isOut, seasons, splitShows, type Show } from "../domain/season";
import { EventCards } from "./event-card";
import { MyShow } from "./my-show";
import { OutsideForm } from "./outside-form";
import { OwnedEntries } from "./owned-entries";
import { RunClips } from "./run-clips";
import { SeasonBudget } from "./season-budget";
import { VolunteerRecord } from "./volunteer-record";

export const mineMetadata: Metadata = { title: "My entries" };

/** Everything a member has entered, here or anywhere else: today first, then what's coming, then the record. */
export async function MinePage() {
  const [r, tz, horses, thanks] = await Promise.all([myRecord(), getTz(), myHorses(), liveText("event_volunteer_words")]);
  const today = todayIn(tz);
  const saved = await findEvents({ who: "saved", from: today, limit: MAP_MAX });
  if (r.failed) return <ErrorState title="Your entries can't be read right now" body="Nothing is lost. Try again in a minute." />;
  const { now, ahead, past } = splitShows(byShow(r.runs), today);
  const both = clashes([...now, ...ahead].filter((s) => s.runs.some((x) => !isOut(x))).map((s) => ({ ...s, id: s.key })));
  const cart = horses.rows.map((h) => ({ id: h.id, label: horseLabel(h), papers: [] }));
  const list = (id: string, title: string, rows: Show[]) => rows.length > 0 && (
    <section aria-labelledby={id} className="grid gap-3"><h2 id={id}>{title}</h2><ul className="grid gap-3 md:grid-cols-2 md:items-start">{rows.map((s) => <MyShow key={s.key} s={s} tz={tz} outside={r.outside as Map<string, OutsideEntry>} horses={cart} today={today} />)}</ul></section>
  );
  const years = seasons(r.runs);
  const thisYear = today.slice(0, YEAR_DIGITS);
  return (
    <div className="grid gap-7">
      <PageHeader title="My entries" sub="Every show you've entered, on HorseGPT or anywhere else." action={<Link href="/events" className={buttonClass("primary", "md")}><Icon name="search" />Find a show</Link>} />
      {both.length > 0 && <div role="status" className="flex gap-3 rounded-[16px] border border-gold-line bg-gold-soft px-4 py-3.5"><Icon name="alert" className="mt-1 shrink-0 text-gold-ink" /><div><p className="font-semibold">Two shows on the same day</p><ul>{both.map(([a, b]) => <li key={a.id + b.id}>{a.event} and {b.event}</li>)}</ul></div></div>}
      {r.runs.length === 0 && <EmptyState icon="ticket" title="No entries yet" body="Enter a show here, or add one you entered somewhere else. They stay together on this page." action={{ label: "Find a show", href: "/events" }} />}
      {list("now-h", "Today", now)}
      {list("ahead-h", "Coming up", ahead)}
      <OwnedEntries today={today} />
      <RunClips />
      <EventCards id="saved-h" title="Saved" sub="Shows you're thinking about." rows={saved.rows} now={new Date()} />
      <details className="rounded-[14px] border border-line bg-card px-4 py-1"><summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold"><Icon name="plus" className="text-teal" />Add an entry from another site</summary><div className="pb-3"><OutsideForm horses={cart} /></div></details>
      <SeasonBudget year={Number(thisYear)} spent={years.find((y) => y.year === thisYear)?.fee_cents ?? 0} />
      {years.length > 0 && (
        <section aria-labelledby="season-h" className="grid gap-3">
          <div className="flex flex-wrap items-baseline gap-4"><h2 id="season-h">By year</h2><a href="/events/mine/csv" download className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Download as a spreadsheet</a></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-[15.5px]"><caption className="sr-only">Your shows, entries and fees by year</caption>
            <thead><tr className="border-b border-line text-[14px] text-muted">{["Year", "Shows", "Entries", "Entry fees", "Scratched"].map((h) => <th key={h} scope="col" className="py-2 pr-3">{h}</th>)}</tr></thead>
            <tbody>{years.map((y) => <tr key={y.year} className="border-b border-line num"><th scope="row" className="py-2 pr-3">{y.year}</th><td>{y.shows}</td><td>{y.entries}</td><td>{money(y.fee_cents)}</td><td>{y.scratched}</td></tr>)}</tbody></table></div>
          <p className="text-[15px] text-muted">Fees only. What you won is in <Link href="/results" className="font-semibold text-teal-dark underline underline-offset-4">Results</Link>.</p>
        </section>
      )}
      <VolunteerRecord shifts={r.shifts} tz={tz} thanks={thanks} now={new Date()} />
      {list("past-h", "Past shows", past)}
    </div>
  );
}
