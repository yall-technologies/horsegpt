import Link from "next/link";
import { sponsorsAllowed } from "@/lib/data/services";
import { money } from "@/lib/producer-core";
import { readLiveFlag } from "@core/policy/live-flag";
import { openSpots, publicSponsors } from "../data/sponsor-public";
import { givesLine } from "../domain/sponsor-rules";
import { Section, cardClass, linkClass } from "./section";
import { SponsorLink } from "./sponsor-link";
import { SeenSponsors } from "./sponsor-seen";

/** Public event page: the event's sponsors. Children under 13 never see sponsors. */
export async function EventSponsors({ eventId }: { eventId: string; slug?: string }) {
  if (!(await sponsorsAllowed())) return null;
  const { rows } = await publicSponsors(eventId);
  if (!rows.length) return null;
  return (
    <Section id="sponsors" title="Sponsors">
      <SeenSponsors ids={rows.map((s) => s.id)}>
        <ul className="grid gap-2 md:grid-cols-2">
          {rows.map((s) => (
            <li key={s.id} className="rounded-[12px] border border-line bg-card px-4 py-3 long-text">
              {s.website ? <SponsorLink id={s.id} href={s.website} className={`inline-flex min-h-11 items-center ${linkClass}`}>{s.name}</SponsorLink> : <span className="font-semibold">{s.name}</span>}
              {s.level && <span className="text-muted"> · {s.level}</span>}
              {s.classes && <p className="text-[15px]"><span>Class:</span> {s.classes.name}</p>}
              {givesLine(s.gives_for) && <p className="text-[15px] font-semibold">{givesLine(s.gives_for)}</p>}
              {s.thanks_text && <p className="text-[15px]">{s.thanks_text}</p>}
            </li>
          ))}
        </ul>
      </SeenSponsors>
    </Section>
  );
}

/** Public event page: a short card when the show still has open spots. */
export async function LookingForSponsors({ eventId }: { eventId: string }) {
  const [on, allowed] = await Promise.all([readLiveFlag("producer_sponsor_board"), sponsorsAllowed()]);
  if (!on || !allowed) return null;
  const spots = await openSpots(eventId);
  if (!spots.length) return null;
  return (
    <aside aria-label="Looking for sponsors" className={cardClass}>
      <p className="font-semibold">This event is looking for sponsors.</p>
      <ul className="grid gap-1">{spots.map((s) => <li key={s.id} className="long-text">{s.title}{Number(s.price_cents) ? ` · ${money(s.price_cents)}` : ""}</li>)}</ul>
      <p><Link href="/sponsors#looking" className={`inline-flex min-h-11 items-center ${linkClass}`}>Ask to sponsor</Link></p>
    </aside>
  );
}
