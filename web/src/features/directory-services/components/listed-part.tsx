import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Icon } from "@core/ui/icons";
import { TrackOnView } from "@features/admin-support";
import { directoryHref, milesText, ratingText, typeLabel, type Listing } from "@/lib/directory-core";
import { bizCards } from "../data/pages";
import { isNear, type ProSearch } from "../domain/search";
import { placeText } from "../domain/words";
import { BizBadges } from "./biz-badges";

const [TAGS, SPORTS] = [2, 2];
/** The public listings that fit the same search, next to the businesses that run their own page. */
export async function ListedPart({ s, biz }: { s: ProSearch; biz: { rows: Listing[]; total: number; failed: boolean } }) {
  const near = isNear(s), cards = await bizCards(biz.rows.map((b) => b.listing_id));
  const more = directoryHref({ q: s.q || s.city, state: s.state || null, type: s.type || null, discipline: s.discipline || null, group: "equine", open: true, lat: s.lat, lng: s.lng, mi: near ? 100 : null });
  return (
    <section aria-labelledby="biz-h" className="grid gap-2">
      <h2 id="biz-h">From the business directory</h2>
      {!biz.failed && <TrackOnView event="directory_search" props={{ surface: "find_a_pro", has_query: Boolean(s.q || s.city), type: s.type || null, discipline: s.discipline || null, state: s.state || null, near_me: near, results: biz.total }} />}
      {biz.failed ? <p className="text-[15px] text-muted">The business directory didn&rsquo;t load. <Link href={more} className="underline">Open it</Link> to try again.</p>
        : biz.rows.length === 0 ? <p className="text-[15px] text-muted">No listed businesses match this search{near ? " within 100 miles" : ""}. <Link href="/businesses" className="underline">Browse the whole directory</Link>.</p>
        : (
          <>
            <p className="text-[15px] text-muted" role="status">{biz.total.toLocaleString("en-US")} listed {biz.total === 1 ? "business matches" : "businesses match"}{near ? ", nearest first" : ""}. Public business details; they may not be on HorseGPT yet.</p>
            <ul className="grid gap-2 md:grid-cols-2" aria-label="Listed businesses">
              {biz.rows.map((b) => {
                const card = cards.get(b.listing_id);
                return (
                  <li key={b.listing_id}>
                    <Link href={`/businesses/${b.slug}`} className="flex h-full min-h-[80px] items-center gap-3 rounded-[16px] border border-line bg-card p-3.5 text-ink no-underline hover:bg-side hover:text-ink">
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold long-text">{b.name}</span>
                        <span className="block text-[15px] text-muted long-text">{[typeLabel(b.main_type) ?? b.type_label, b.disciplines?.slice(0, SPORTS).join(", "), placeText(b)].filter(Boolean).join(" · ")}</span>
                        {milesText(b.distance_km) && <span className="block text-[15px] font-semibold">{milesText(b.distance_km)}</span>}
                        {ratingText(b) && <span className="block text-[15px]">{ratingText(b)}</span>}
                        {card && <BizBadges f={card} />}
                        {(b.type_tags ?? []).map(typeLabel).filter(Boolean).slice(0, TAGS).map((t) => <Badge key={t!} className="mr-1 mt-1">{t}</Badge>)}
                      </span>
                      <Icon name="chevronRight" className="text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {biz.total > biz.rows.length && <Link href={more} className="inline-flex min-h-12 items-center gap-1 font-semibold">See all {biz.total.toLocaleString("en-US")} in the business directory<Icon name="chevronRight" /></Link>}
          </>
        )}
    </section>
  );
}
