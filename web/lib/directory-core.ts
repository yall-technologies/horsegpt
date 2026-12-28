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
  main_type?: BusinessType | null; // what the business is (Dec 16 type sort); "unsure" when there was no clear sign
  type_tags?: string[] | null;     // other things it also does
  breeds?: string[] | null;        // Quarter Horse, Friesian, Draft horse... (Dec 16 v2)
  /** true when the website's domain no longer exists (DNS check, Dec 16). Shown as plain text, not a link. */
  website_dead?: boolean;
};
export type GeoPrecision = "street" | "zip" | "town" | "admin";
export type MapPoint = Pick<Listing, "listing_id" | "slug" | "name" | "page_kind" | "city" | "state" | "google_rating" | "closed" | "main_type"> & {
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

// What each listing actually is (Kinnon, Dec 16 2026 06:25 UTC: "does it break them down to what they actually are?").
// One main type per listing plus extra type tags, set by web/scripts/directory/classify_types.py from the Google type,
// name, description and product list. "unsure" = no clear sign (never a guess). Same keys as the directory database.
export const BUSINESS_TYPES = [
  ["vet", "Veterinarian"],
  ["farrier", "Farrier"],
  ["dentist", "Equine dentist"],
  ["bodywork", "Chiropractor, massage or bodywork"],
  ["trainer", "Trainer"],
  ["lessons", "Riding lessons or camp"],
  ["boarding_barn", "Boarding barn"],
  ["breeder", "Breeder or stud farm"],
  ["trail_rides", "Trail rides, rentals or carriage"],
  ["therapy_riding", "Therapeutic riding"],
  ["rescue", "Rescue or sanctuary"],
  ["feed_store", "Feed or farm store"],
  ["tack_store", "Tack or western store"],
  ["trailer_dealer", "Trailer dealer"],
  ["hauler", "Horse hauling"],
  ["venue", "Arena, venue or showground"],
  ["sales_auction", "Horse sale or auction"],
  ["club", "Club or association"],
  ["trail_park", "Trail, park or campground"],
  ["guest_ranch", "Guest ranch or lodging"],
  ["insurance", "Insurance"],
  ["photographer", "Photographer or video"],
  ["farm_ranch", "Horse farm or ranch (services not listed)"],
  ["other", "Other business"],
  ["non_horse", "Non-horse business"],
  ["unsure", "Type not sure yet"],
] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number][0];
export const BUSINESS_TYPE_LABEL: Record<string, string> = Object.fromEntries(BUSINESS_TYPES);
export const isBusinessType = (t: unknown): t is BusinessType => typeof t === "string" && Object.hasOwn(BUSINESS_TYPE_LABEL, t);
// Short plural names for the filter list
export const typeLabel = (t: string | null | undefined): string | null => (t && t !== "unsure" ? BUSINESS_TYPE_LABEL[t] ?? null : null);

// Find a pro kinds (profiles.service_kind) -> directory type, and back. Find a pro shows the same type list.
export const PRO_KIND_TO_TYPE: Record<string, BusinessType | null> = {
  vet: "vet", farrier: "farrier", dentist: "dentist", chiropractor: "bodywork", therapist: "bodywork", trainer: "trainer",
  boarding_barn: "boarding_barn", hauler: "hauler", feed_store: "feed_store", tack_store: "tack_store",
  breeding_station: "breeder", insurance: "insurance", other: null,
};
// Types a member's own page can carry (their service_kind), for the member half of Find a pro
export const TYPE_TO_PRO_KIND: Partial<Record<BusinessType, string>> = {
  vet: "vet", farrier: "farrier", dentist: "dentist", bodywork: "therapist", trainer: "trainer", boarding_barn: "boarding_barn",
  hauler: "hauler", feed_store: "feed_store", tack_store: "tack_store", breeder: "breeding_station", insurance: "insurance",
};
// Riding disciplines (clean list from the Dec 16 re-sort; same words as the directory database)
export const DISCIPLINES = [
  "Barrel racing", "Pole bending", "Roping", "Reining", "Cutting", "Reined cow horse", "Ranch riding and versatility",
  "Team penning and sorting", "Western pleasure", "Halter", "Dressage", "Western dressage", "Hunter/jumper", "Eventing",
  "Saddle seat", "Racing", "Harness racing", "Polo", "Driving", "Endurance and trail competition", "Trail riding",
  "Gaited horses", "Vaulting", "Mounted shooting", "Rodeo", "Gymkhana and speed events", "Liberty and horsemanship",
  "Therapeutic riding",
] as const;
// Older mapping to service tags (kept for old links and tests)
export const PRO_KIND_TO_SERVICE: Record<string, string | null> = {
  vet: "Veterinary", farrier: "Farrier", dentist: "Dentist", chiropractor: "Chiropractic and bodywork",
  therapist: "Chiropractic and bodywork", trainer: "Training", boarding_barn: "Boarding", hauler: "Hauling",
  feed_store: "Feed", tack_store: "Tack", breeding_station: "Breeding", insurance: "Insurance", other: null,
};
// Types offered in Find a pro (horse services a member would look for)
export const PRO_TYPES = BUSINESS_TYPES.filter(([k]) => !["farm_ranch", "other", "non_horse", "unsure"].includes(k));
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
// What the business owner reads when someone asks: "Sam says they ride for Cedar Draw".
export const LINK_ROLE_CLAIM: Record<LinkRole, string> = {
  rides_for: "they ride for",
  trains_with: "they train with",
  boards_at: "their horse boards at",
  works_for: "they work for",
  customer: "they are a customer of",
  other: "they are connected to",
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

export function directoryHref(p: { q?: string; state?: string | null; kind?: string | null; type?: string | null; discipline?: string | null; breed?: string | null; group?: string | null; service?: string | null; sort?: string | null; open?: boolean | null; page?: number; lat?: number | null; lng?: number | null; mi?: number | null; view?: string | null }) {
  const s = new URLSearchParams();
  if (p.q) s.set("q", p.q);
  if (p.state) s.set("state", p.state);
  if (p.kind) s.set("kind", p.kind);
  if (p.type) s.set("type", p.type);
  if (p.discipline) s.set("discipline", p.discipline);
  if (p.breed) s.set("breed", p.breed);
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
  limit: { text: "That's all the claims you can send today. Try again tomorrow.", error: true },
  link_sent: { text: "Sent. It shows on the business page once the business says yes." },
  link_removed: { text: "Removed." },
  tie_sent: { text: "Sent. Your horse shows on the business page once the business says yes." },
  not_ready: { text: "This isn't switched on yet. Try again soon.", error: true },
  failed: { text: "That didn't go through. Check your signal and try again.", error: true },
  bad_invite: { text: "That claim link is used up or expired. You can still claim from the business page.", error: true },
};

// Town (and state) from a one-line address like "123 Main St, Weatherford, TX 76086" or "Weatherford, TX".
// Used when a listing's town field is empty but its address has one. Returns nulls when it can't tell.
export function placeFromAddress(address: string | null | undefined): { city: string | null; state: string | null } {
  const parts = (address ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return { city: null, state: null };
  let i = parts.length - 1;
  if (/^(usa|us|united states( of america)?)$/i.test((parts[i] ?? ""))) i -= 1;
  const m = parts[i]?.match(/^([A-Za-z]{2})(?:\s+\d{5}(?:-\d{4})?)?$/);
  if (!m || i < 1) return { city: null, state: null };
  const city = parts[i - 1];
  // A street line ("123 Main St") is not a town.
  if (!city || /\d/.test(city)) return { city: null, state: (m[1] ?? "").toUpperCase() };
  return { city, state: (m[1] ?? "").toUpperCase() };
}
