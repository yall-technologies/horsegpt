import Link from "next/link";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { showClasses, type ShowClass } from "../data/shows";
import { RaceFrame } from "./race-frame";
import { ShowCard } from "./show-card";

export async function ShowsPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const sp = await searchParams;
  const event = sp.event && /^[0-9a-f-]{36}$/i.test(sp.event) ? sp.event : undefined;
  const on = await readLiveFlag("race_shows");
  const [r, tz] = await Promise.all([on ? showClasses(event) : null, getTz()]);
  const shows = new Map<string, ShowClass[]>();
  for (const c of r?.rows ?? []) shows.set(c.event_id, [...(shows.get(c.event_id) ?? []), c]);
  return (
    <RaceFrame tab="shows" title="Picks at shows" sub="The show&rsquo;s own results score these by themselves.">
      {!r || r.state === "missing" ? <EmptyState icon="ribbon" title="Picks at shows aren&rsquo;t switched on" body="Races at the track still work." action={{ label: "See the races", href: "/race-picks" }} />
        : r.state === "error" ? <ErrorState title="The shows didn&rsquo;t load." body="Reload the page to try again." />
          : !shows.size ? <EmptyState icon="ribbon" title="No classes to pick yet" body="Classes show here when a show office on HorseGPT posts entries." action={{ label: "See events", href: "/events" }} />
            : [...shows].map(([id, classes]) => <ShowCard key={id} classes={classes} tz={tz} />)}
      {event && <Link href="/race-picks/shows" className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">All shows</Link>}
    </RaceFrame>
  );
}
