import Link from "next/link";
import { eventLabel } from "@/lib/event-status";
import { LoadFailed } from "@/components/social/states";
import { Badge, EmptyState, Icon } from "@core/ui";
import type { Loaded } from "@core/data/safe";
import type { FanEvent } from "../data/fan";
import { showDates } from "../domain/fan-dates";

/** The shows the fan games are open for. */
export function FanEvents({ events }: { events: Loaded<FanEvent> }) {
  if (events.state === "missing") return <EmptyState icon="ribbon" title="Fan games aren't switched on yet" body="Nothing was lost. Try again later." />;
  if (events.state === "error") return <LoadFailed what="events" href="/fan" />;
  if (events.rows.length === 0) return (
    <EmptyState icon="ribbon" title="No events to play yet" body="Fan games open for shows on HorseGPT from a month back to three months ahead."
      action={{ label: "See events", href: "/events" }} />
  );
  return (
    <ul className="grid grid-cols-1 gap-2" aria-label="Events">
      {events.rows.map((e) => {
        const l = eventLabel({ startsOn: e.starts_on, endsOn: e.ends_on, resultsCount: e.results_in });
        return (
          <li key={e.id}>
            <Link href={`/fan?event=${e.id}`} className="flex min-h-16 items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-soft md:p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-gold-ink"><Icon name="ribbon" size={22} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{e.name}</span>
                <span className="block truncate text-[14.5px] text-muted">{[showDates(e), [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</span>
              </span>
              {e.picks_open ? <Badge tone="teal">Picks open</Badge> : l.resultsIn ? <Badge tone="gold">Results in</Badge> : l.phase === "live" ? <Badge tone="teal">Live now</Badge> : null}
              {e.my_picks > 0 && <Badge>{e.my_picks} picked</Badge>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
