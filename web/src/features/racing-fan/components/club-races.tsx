import Link from "next/link";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { fanRaces } from "../data/fan-races";
import { lockMinutes } from "../data/numbers";
import { pickedIn } from "../data/races";
import { RaceTile } from "./race-tile";

const clock = () => new Date().getTime();

/** Where a fan club's horse or rider runs next. */
export async function ClubRaces({ kind, name }: { kind: "horse" | "rider"; name: string }) {
  const [tz, lock] = await Promise.all([getTz(), lockMinutes()]);
  const today = todayIn(tz);
  const r = await fanRaces(kind, name, today);
  const picked = await pickedIn(r.rows.map((x) => x.id));
  const facts = { today, tz, lock, now: clock() };
  return (
    <section aria-labelledby="ahead-h" className="grid gap-2">
      <h2 id="ahead-h" className="text-[18px] long-text">Races ahead with {name}</h2>
      {r.state !== "ok" ? <ErrorState title="Those races didn't load" body="Try again in a minute." />
        : !r.rows.length ? <EmptyState icon="horse" title="No races ahead yet" body="When a race with this name is added, it shows here." action={{ label: "See the races", href: "/race-picks" }} />
        : <ul className="grid gap-2 md:grid-cols-2">{r.rows.map((race) => <li key={race.id}><RaceTile race={race} picked={picked.has(race.id)} facts={facts} /></li>)}</ul>}
      <Link href={`/results/find?${new URLSearchParams({ q: name })}`} className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Look up past results</Link>
    </section>
  );
}
