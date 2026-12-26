import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { addDays, dayTitle, isYmd } from "@/lib/care-dates";
import { TRACK_MAX } from "../config/limits";
import { mySettings } from "../data/me";
import { listRaces, pickedIn } from "../data/races";
import { tileFacts } from "../data/tile-facts";
import { DayBoard } from "./day-board";
import { RaceFrame } from "./race-frame";
import { RaceOfDay } from "./race-of-day";
import { ResultsHidden } from "./results-hidden";
import { TileList } from "./tile-list";

const dayHref = (date: string, track: string, show = false) => `/race-picks/day?${new URLSearchParams({ ...(track && { track }), date, ...(show && { show: "1" }) })}`;

export async function DayPage({ searchParams }: { searchParams: Promise<{ track?: string; date?: string; show?: string }> }) {
  const sp = await searchParams;
  const facts = await tileFacts();
  const good = isYmd(sp.date);
  const day = good ? sp.date! : facts.today, track = good ? (sp.track ?? "").trim().slice(0, TRACK_MAX) : "";
  const [r, settings, clubs] = await Promise.all([listRaces({ from: day, to: day, track }), mySettings(), readLiveFlag("race_clubs")]);
  const races = [...r.rows].sort((a, b) => a.track.localeCompare(b.track) || a.race_no - b.race_no);
  const picked = await pickedIn(races.map((x) => x.id));
  const hidden = settings.hide_results && day === facts.today && sp.show !== "1";
  return (
    <RaceFrame tab="races" title={track || "All tracks"} sub={dayTitle(day)}
      action={clubs && track ? <ButtonLink href={`/race-picks/leagues/new?${new URLSearchParams({ kind: "watch", date: day, track })}`}>Start a watch party</ButtonLink> : undefined}>
      <nav aria-label="Other days" className="flex flex-wrap gap-2">
        <ButtonLink href={dayHref(addDays(day, -1), track)} size="sm">Previous day</ButtonLink>
        <ButtonLink href={dayHref(addDays(day, 1), track)} size="sm">Next day</ButtonLink>
      </nav>
      {r.state === "error" ? <ErrorState title="Races didn&rsquo;t load." body="Reload the page to try again." />
        : r.state === "missing" ? <EmptyState icon="flag" title="Race picks aren&rsquo;t switched on yet" body="Races show here once it opens." />
          : !races.length ? <EmptyState icon="calendar" title="No races this day" body="Try another day, or add a race from the program." action={{ label: "Add a race", href: "/race-picks/new" }} />
            : (
              <>
                <section aria-labelledby="day-races" className="grid gap-3">
                  <h2 id="day-races" className="text-[19px]">Races</h2>
                  <TileList races={races} picked={picked} facts={facts} />
                </section>
                {hidden ? <ResultsHidden href={dayHref(day, track, true)} /> : <><RaceOfDay day={day} races={races} /><DayBoard day={day} track={track} /></>}
              </>
            )}
      <Link href="/race-picks" className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Back to all races</Link>
    </RaceFrame>
  );
}
