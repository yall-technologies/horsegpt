// A public listing as its business wants it shown: its own facts win, and what it keeps off the page is gone.
import type { Listing } from "@/lib/directory-core";
import { hoursText } from "@/lib/booking-core";
import type { BizPage } from "./types";

type Own = Pick<BizPage, "hidden_facts" | "phone" | "email" | "address" | "hours" | "hours_note" | "comes_to_you" | "closed">;

export function withOwnFacts(l: Listing, own: Own | null): Listing {
  if (!own) return l;
  const off = new Set(own.hidden_facts);
  const noPlace = off.has("address") || own.comes_to_you;
  const noMap = noPlace || off.has("map");
  const first = (mine: string | null, listed: string[] | undefined) => (mine ? [mine, ...(listed ?? []).filter((x) => x !== mine)] : listed);
  const hours = own.hours.length ? hoursText(own.hours) : own.hours_note ?? l.hours;
  return {
    ...l, hours, closed: own.closed || l.closed,
    phones: off.has("phone") ? [] : first(own.phone, l.phones), phone: off.has("phone") ? null : own.phone ?? l.phone, emails: off.has("email") ? [] : first(own.email, l.emails),
    address: noPlace ? null : own.address ?? l.address, lat: noMap ? null : l.lat, lng: noMap ? null : l.lng, geo_precision: noMap ? null : l.geo_precision,
    people: off.has("people") ? [] : l.people, google_rating: off.has("rating") ? null : l.google_rating, google_reviews: off.has("rating") ? null : l.google_reviews,
    description: off.has("description") ? null : l.description, links: off.has("links") ? null : l.links,
  };
}
