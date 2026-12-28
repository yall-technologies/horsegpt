import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { RACES_READ } from "../config/limits";
import { racesByIds } from "../data/races";
import { RaceTile, type TileFacts } from "./race-tile";

/** Races I picked in that have no results yet. `ids` come newest first. */
export async function OpenPicks({ ids, facts }: { ids: string[]; facts: TileFacts }) {
  const r = await racesByIds(ids.slice(0, RACES_READ));
  const races = [...r.rows].sort((a, b) => a.race_date.localeCompare(b.race_date) || (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));
  return (
    <section aria-labelledby="open-h" className="grid gap-2">
      <h2 id="open-h" className="text-[18px]">Waiting for results</h2>
      {r.state === "error" ? <ErrorState title="Those races didn't load" body="Try again in a minute." />
        : !races.length ? <EmptyState icon="flag" title="Nothing waiting" body="Every race you picked has its results." action={{ label: "See the races", href: "/race-picks" }} />
        : <ul className="grid gap-2 md:grid-cols-2">{races.map((race) => <li key={race.id}><RaceTile race={race} picked facts={facts} /></li>)}</ul>}
    </section>
  );
}
