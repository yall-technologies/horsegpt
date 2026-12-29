import Link from "next/link";
import { redirect } from "next/navigation";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { addDays } from "@/lib/care-dates";
import { LIST_DAYS, PAST_SHOWN } from "../config/limits";
import { mySettings } from "../data/me";
import { followedAhead, listRaces, pickedIn } from "../data/races";
import { tileFacts } from "../data/tile-facts";
import { homeSections } from "../domain/home-sections";
import { phaseOf } from "../domain/race";
import { HomeFilters, homeHref } from "./home-filters";
import { HomeSection } from "./home-section";
import { PointsHelp } from "./points-help";
import { RaceFrame } from "./race-frame";
import { WeekTop } from "./week-top";

type Search = { tab?: string; deleted?: string; sport?: string; left?: string; show?: string };

export async function RacesHome({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  if (sp.tab === "leaders") redirect("/race-picks/leaders");
  const facts = await tileFacts();
  const [races, followed, settings] = await Promise.all([listRaces({ from: addDays(facts.today, -LIST_DAYS), today: facts.today }), followedAhead(facts.today), mySettings()]);
  const picked = await pickedIn(races.rows.map((r) => r.id));
  const sport = sp.sport ?? "", left = sp.left === "1", show = sp.show === "1";
  const rows = races.rows.filter((r) => (!sport || r.discipline === sport) && (!left || (!picked.has(r.id) && phaseOf(r, facts.lock, facts.now) === "open")));
  const names = new Map<string, Set<string>>();
  for (const f of followed.rows) names.set(f.card_id, (names.get(f.card_id) ?? new Set()).add(f.followed));
  const notes = new Map([...names].map(([id, n]) => [id, `${[...n].join(" and ")} ${n.size === 1 ? "is" : "are"} entered`]));
  const s = homeSections(rows, new Set(notes.keys()), facts.lock, facts.now);
  const list = { picked, notes, facts };
  return (
    <RaceFrame tab="races" title="Race picks" sub="Guess the winners at the track and at shows. For fun and points only."
      action={races.state === "missing" ? undefined : <ButtonLink href="/race-picks/new" variant="primary" icon="plus">Add a race</ButtonLink>}>
      {sp.deleted && <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2">The race was deleted.</p>}
      {races.state === "error" ? <ErrorState title="Races didn&rsquo;t load." body="It may be a weak signal. Reload the page to try again." />
        : races.state === "missing" ? <EmptyState icon="flag" title="Race picks aren&rsquo;t switched on yet" body="Nothing is lost. It opens here as soon as it&rsquo;s ready." action={{ label: "Back to Events", href: "/events" }} />
          : !races.rows.length ? (
            <EmptyState icon="flag" title="No races yet" body="Add a race from the program or a CSV file, then everyone can make picks." action={{ label: "Add a race", href: "/race-picks/new" }}>
              <Link href="/race-picks/shows" className="inline-flex min-h-12 items-center font-semibold underline">Or pick a class at a show</Link>
            </EmptyState>
          ) : (
            <>
              <HomeFilters sports={[...new Set(races.rows.map((r) => r.discipline))].sort()} sport={sport} left={left} show={show} />
              {!rows.length && <EmptyState title="No races match" body="Choose All races to see everything again." action={{ label: "All races", href: homeHref("", false, show) }} />}
              <HomeSection title="Closing soon" races={s.soon} {...list} />
              <HomeSection title="Horses and riders you follow" races={s.followed} {...list} />
              <HomeSection title="Today and coming up" races={s.coming} {...list} />
              <HomeSection title="Waiting for results" races={s.waiting} {...list} />
              <HomeSection title="Results in" races={s.results} shown={PAST_SHOWN} {...list} />
              <WeekTop today={facts.today} hidden={settings.hide_results && !show} showHref={homeHref(sport, left, true)} />
            </>
          )}
      {races.state === "ok" && <PointsHelp />}
    </RaceFrame>
  );
}
