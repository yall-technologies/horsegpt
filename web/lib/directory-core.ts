// Shared (client-safe) pieces of the business directory.

export const DIRECTORY_KINDS = ["farm", "business", "trainer", "organization", "event"] as const;
export type DirectoryKind = (typeof DIRECTORY_KINDS)[number];

export const DIRECTORY_KIND_LABEL: Record<DirectoryKind, string> = {
  farm: "Farms, ranches and stables",
  business: "Stores and services",
  trainer: "Trainers and riding schools",
  organization: "Clubs and associations",
  event: "Rodeos and event grounds",
};

// What a directory listing shows (Kinnon, 2026-12-16 03:01 UTC: everything the list has). People are never listed.
export type ListingLinks = Partial<Record<"facebook" | "instagram" | "tiktok" | "youtube" | "x" | "linkedin" | "contact_page" | "booking_page", string[]>>;
export type Listing = {
  listing_id: string;
  slug: string;
  name: string;
  type_label: string | null;
  page_kind: DirectoryKind;
  disciplines: string[];
  city: string | null;
  state: string | null;
  website: string | null;
  phone?: string | null;           // first phone, in search results
  phones?: string[];               // full page only
  emails?: string[];
  address?: string | null;
  hours?: string | null;
  links?: ListingLinks | null;
  description?: string | null;
  listing_group?: "equine" | "non_equine";
  google_rating?: number | string | null;   // numeric comes back as a number or a string
  google_reviews?: number | null;
  closed?: boolean | null;
  google_as_of?: string | null;    // date, full page only
  services?: string[] | null;
  people?: ListingPerson[] | null; // full page only; name and role only
  lat?: number | null;             // map point (step 3, Dec 16): street / ZIP area / town centre
  lng?: number | null;
  geo_precision?: GeoPrecision | null;
  distance_km?: number | null;     // search results when "near me" is on
};
export type GeoPrecision = "street" | "zip" | "town" | "admin";
export type MapPoint = Pick<Listing, "listing_id" | "slug" | "name" | "page_kind" | "city" | "state" | "google_rating" | "closed"> & {
  lat: number; lng: number; geo_precision: GeoPrecision; total: number;
};

// How exact the pin is, in plain words.
export const PRECISION_TEXT: Record<GeoPrecision, string> = {
  street: "Pin at the street address",
  zip: "Pin at the ZIP code area (address not exact)",
  town: "Pin at the town centre (no street address on file)",
  admin: "Pin placed by HorseGPT staff",
};

export const RADIUS_MILES = [10, 25, 50, 100, 250] as const;
export const kmToMiles = (km: number) => km * 0.621371;
export function milesText(km: number | null | undefined): string | null {
  if (km == null || !Number.isFinite(Number(km))) return null;
  const mi = kmToMiles(Number(km));
  return mi < 1 ? "under 1 mile away" : `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} miles away`;
}

// Find a pro kinds -> business directory service tags (same words the directory stores)
export const PRO_KIND_TO_SERVICE: Record<string, string | null> = {
  vet: "Veterinary", farrier: "Farrier", dentist: "Dentist", chiropractor: "Chiropractic and bodywork",
  therapist: "Chiropractic and bodywork", trainer: "Training", boarding_barn: "Boarding", hauler: "Hauling",
  feed_store: "Feed", tack_store: "Tack", breeding_station: "Breeding", insurance: "Insurance", other: null,
};
export type ListingPerson = { name: string; role: string };

// Service tags (same list as the directory database).
export const SERVICES = [
  "Arena or venue", "Boarding", "Breeding", "Chiropractic and bodywork", "Construction", "Dentist", "Farrier", "Feed",
  "Hauling", "Insurance", "Lessons", "Photography", "Rescue", "Saddle maker", "Sales", "Tack", "Trailers", "Training", "Veterinary",
] as const;

// "4.7 ★ (52 Google reviews)" or null when there is no rating.
export function ratingText(l: Pick<Listing, "google_rating" | "google_reviews">): string | null {
  const r = l.google_rating == null ? NaN : Number(l.google_rating);
  if (!Number.isFinite(r) || r <= 0) return null;
  const n = Number(l.google_reviews ?? 0);
  return `${r.toFixed(1)} ★` + (n > 0 ? ` (${n.toLocaleString("en-US")} Google ${n === 1 ? "review" : "reviews"})` : "");
}

// "Jun 30, 2026" from a date like 2026-06-30 (no timezone shift).
export function shortDate(d: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d ?? "");
  if (!m) return null;
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1];
  return mon ? `${mon} ${Number(m[3])}, ${m[1]}` : null;
}

// Businesses from the non-horse contact lists (Kinnon, 2026-12-16 03:12 UTC) carry this tag.
export const NON_EQUINE_LABEL = "Non-equine service";

export const LINK_KIND_LABEL: Record<keyof ListingLinks, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  x: "X",
  linkedin: "LinkedIn",
  contact_page: "Contact page",
  booking_page: "Booking page",
};

// tel: link for a US number shown as (555) 123-4567.
export function telHref(phone: string): string | null {
  const d = phone.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `tel:+1${d}` : null;
}

// sms: link for a US number.
export function smsHref(phone: string): string | null {
  const d = phone.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `sms:+1${d}` : null;
}

// Google Maps directions to the listing's address, or to its town when there is no street address.
export function directionsHref(l: { address?: string | null; city?: string | null; state?: string | null }): string | null {
  const dest = l.address?.trim() || [l.city, l.state].filter(Boolean).join(", ");
  if (!dest) return null;
  const withPlace = l.address && l.city && !l.address.toLowerCase().includes(l.city.toLowerCase())
    ? [l.address, l.city, l.state].filter(Boolean).join(", ") : dest;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(withPlace)}`;
}

// mailto: link only for a plain email address.
export function mailHref(email: string): string | null {
  return /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(email) ? `mailto:${email}` : null;
}

export const LINK_ROLES = ["rides_for", "trains_with", "boards_at", "works_for", "customer", "other"] as const;
export type LinkRole = (typeof LINK_ROLES)[number];
export const LINK_ROLE_LABEL: Record<LinkRole, string> = {
  rides_for: "I ride for them",
  trains_with: "I train with them",
  boards_at: "My horse boards here",
  works_for: "I work for them",
  customer: "I'm a customer",
  other: "Something else",
};
export const LINK_ROLE_COUNT: Record<LinkRole, string> = {
  rides_for: "ride for them",
  trains_with: "train with them",
  boards_at: "board here",
  works_for: "work here",
  customer: "are customers",
  other: "are connected",
};

export const HORSE_TIE_ROLES = [
  ["lives_at", "Lives here"],
  ["trainer", "Trained here"],
  ["breeder", "Bred here"],
  ["standing_location", "Stands at stud here"],
  ["other", "Something else"],
] as const;

export function isLinkRole(v: string): v is LinkRole {
  return (LINK_ROLES as readonly string[]).includes(v);
}

// A website link that is safe to show: http(s) only, no spaces or credentials.
export function safeWebsite(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function websiteLabel(url: string): string {
  try {
    const u = new URL(url);
    return (u.hostname.replace(/^www\./, "") + (u.pathname !== "/" ? u.pathname : "")).replace(/\/$/, "").slice(0, 60);
  } catch {
    return url.slice(0, 60);
  }
}

export function directoryHref(p: { q?: string; state?: string | null; kind?: string | null; discipline?: string | null; group?: string | null; service?: string | null; sort?: string | null; open?: boolean | null; page?: number; lat?: number | null; lng?: number | null; mi?: number | null; view?: string | null }) {
  const s = new URLSearchParams();
  if (p.q) s.set("q", p.q);
  if (p.state) s.set("state", p.state);
  if (p.kind) s.set("kind", p.kind);
  if (p.discipline) s.set("discipline", p.discipline);
  if (p.group) s.set("group", p.group);
  if (p.service) s.set("service", p.service);
  if (p.sort) s.set("sort", p.sort);
  if (p.open) s.set("open", "1");
  if (p.lat != null && p.lng != null) { s.set("lat", String(p.lat)); s.set("lng", String(p.lng)); }
  if (p.mi) s.set("mi", String(p.mi));
  if (p.view) s.set("view", p.view);
  if (p.page) s.set("page", String(p.page));
  const qs = s.toString();
  return `/businesses${qs ? `?${qs}` : ""}`;
}

export const CLAIM_MESSAGES: Record<string, { text: string; error?: boolean }> = {
  approved: { text: "Done. Your phone matched the number listed for this business, so the page is yours now." },
  pending: { text: "Claim sent. Your phone isn't one of the numbers listed for this business, so HorseGPT staff will check it. You'll get a notification." },
  phone_needed: { text: "Add and confirm your cell phone first (we text you a code). Then come back and claim.", error: true },
  already_claimed: { text: "This business already has an owner. Ask to be added instead.", error: true },
  claim_open: { text: "You already have a claim waiting on this business.", error: true },
  limit: { text: "That's the limit for today (5 claims). Try again tomorrow.", error: true },
  link_sent: { text: "Sent. It shows on the business page once the business says yes." },
  link_removed: { text: "Removed." },
  tie_sent: { text: "Sent. Your horse shows on the business page once the business says yes." },
  not_ready: { text: "This isn't switched on yet. Try again soon.", error: true },
  failed: { text: "That didn't go through. Check your signal and try again.", error: true },
  bad_invite: { text: "That claim link is used up or expired. You can still claim from the business page.", error: true },
};
