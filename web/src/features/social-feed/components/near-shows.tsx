import Link from "next/link";
import { nearNow } from "../data/places";
import { LocalDay } from "./local-day";
import { NearMeButton } from "./near-me-button";

const AT = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/;
const SHOWN = 6;

/** What's on near me in the next week, above the posts under Near me. ?at= is where this phone said it is. */
export async function NearShows({ at }: { at?: string }) {
  const m = AT.exec(at ?? ""), shows = (await nearNow(m ? { lat: Number(m[1]), lng: Number(m[2]) } : null)).rows;
  return (
    <section aria-labelledby="near-h" className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <h2 id="near-h" className="text-[17px]">On near you this week</h2>
      {shows.length === 0 ? <p className="text-muted">No shows on file {m ? "close to you" : "in your state"} this week.</p> : (
        <ul className="divide-y divide-line">{shows.slice(0, SHOWN).map((e) => (
          <li key={e.id}><Link href={`/events/${e.slug}`} className="grid min-h-12 gap-0.5 py-2 text-ink no-underline"><span className="long-text font-semibold">{e.name}</span>
            <span className="text-[15px] text-muted"><LocalDay day={e.starts_on} /> · {[e.city, e.state].filter(Boolean).join(", ")}{e.miles !== null && ` · ${e.miles} miles`}{e.friends > 0 && ` · ${e.friends} ${e.friends === 1 ? "friend" : "friends"} going`}</span></Link></li>))}</ul>
      )}
      <div className="flex flex-wrap items-center gap-x-5">{!m && <NearMeButton />}<Link href="/feed/map" className="inline-flex min-h-12 items-center font-semibold">Open the map</Link><Link href="/events" className="inline-flex min-h-12 items-center font-semibold">All events</Link></div>
    </section>
  );
}
