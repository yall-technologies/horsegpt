import Link from "next/link";
import { dateRange, osmLink } from "@/lib/events-core";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { Icon } from "@core/ui/icons";
import type { Found } from "../data/find";
import { placeOf } from "./event-card";
import { EventsMap } from "./events-map";

export function MapList({ rows, me }: { rows: Found[]; me: { lat: number; lng: number } | null }) {
  const placed = rows.filter((e): e is Found & { lat: number; lng: number } => e.lat != null && e.lng != null);
  const missing = rows.length - placed.length;
  const sorted = me ? [...placed].sort((a, b) => (a.miles ?? 0) - (b.miles ?? 0)) : placed;
  return (
    <section aria-labelledby="map-h" className="grid gap-3">
      <h2 id="map-h">Events on the map</h2>
      {sorted.length === 0 ? <EmptyState icon="pin" title="No events with a map spot" body="Nothing that fits your search has a known town or arena yet. The list has them all." action={{ label: "See the list", href: "/events" }} /> : (
        <>
          <EventsMap me={me} points={sorted.map((e) => ({ name: e.name, slug: e.slug, when: dateRange(e.starts_on, e.ends_on), place: placeOf(e), lat: e.lat, lng: e.lng }))} />
          <p className="text-[15px] text-muted">{me ? "Closest first. The gold pin is you." : "Tap Near me to sort by distance."} Some pins mark the town, not the arena gate.
            {missing > 0 && ` ${missing} more ${missing === 1 ? "event has" : "events have"} no map spot yet: see the list.`}</p>
          <ol className="grid gap-2">
            {sorted.map((e, i) => (
              <li key={e.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4 md:grid-cols-[auto_1fr_auto] md:items-center">
                <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-full bg-teal font-bold text-white num">{i + 1}</span>
                <div className="min-w-0">
                  <Link href={`/events/${e.slug}`} className="font-semibold text-teal-dark underline underline-offset-4 long-text">{e.name}</Link>
                  <p className="text-[15px] text-muted">{dateRange(e.starts_on, e.ends_on)} · {placeOf(e)}{e.miles != null ? ` · ${Math.round(e.miles)} mi away` : ""}</p>
                </div>
                <a href={osmLink(e.lat, e.lng)} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}><Icon name="pin" />Open map<span className="sr-only"> for {e.name} (opens OpenStreetMap)</span></a>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
