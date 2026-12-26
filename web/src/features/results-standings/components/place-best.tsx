import Link from "next/link";
import { ButtonLink } from "@core/ui/button";
import { day, eventHref, timeOrScore } from "@/components/results/format";
import { readLiveFlag } from "@core/policy/live-flag";
import { FASTEST_SHOWN } from "../config/limits";
import { resultNumbers } from "../data/numbers";
import { pastShows } from "../data/past-shows";
import { fastestOf } from "../domain/place-best";
import { chanceHref, type At } from "../domain/show-ref";

/** The fastest runs of the latest shows at an arena or by a producer. Arenas differ, so times only compare within one. */
export async function PlaceBest({ at }: { at: At }) {
  const [n, chances] = await Promise.all([resultNumbers(["results_past_shows"]), readLiveFlag("results_chances")]);
  const shows = n ? await pastShows(at.what, at.name, n.results_past_shows) : null;
  const best = shows ? fastestOf(shows, FASTEST_SHOWN) : [];
  if (!shows || !best.length) return null;
  return (
    <section aria-labelledby="best-h" className="grid gap-2">
      <h2 id="best-h">Fastest at the latest shows</h2>
      <ol className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="place-best">
        {best.map(({ show, line: l }, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-4 px-4 py-3 md:px-5">
            <strong className="w-24 num">{timeOrScore(l.time_sec, null)}</strong>
            <span className="min-w-0 flex-1"><span className="block font-semibold long-text">{[l.rider, l.horse].filter(Boolean).join(" · ")}</span>
              <Link href={eventHref(show.src, show.ref)} className="inline-flex min-h-11 items-center text-[14.5px] underline long-text">{show.name}, {day(show.start_date)}</Link></span>
          </li>
        ))}
      </ol>
      <p className="text-[15px] text-muted"><span>Shows looked at:</span> <span className="num">{shows.length}</span>. <span>This isn&apos;t the all-time record.</span></p>
      {chances && <p><ButtonLink href={chanceHref({ at })} size="sm" icon="gauge">Would I get a check here?</ButtonLink></p>}
    </section>
  );
}
