// Marketplace rules with no server or database: kinds, filters in the address, prices, ages, the ad
// checks members see before saving, and the "Write my ad" fallback draft. Unit-tested in
// tests/unit/market.test.mjs (plain TypeScript, no path aliases, so node --test can load it).
import { HORSE_KINDS, KINDS, KIND_LABEL, isHorseKind, isKind, type Kind } from "./kinds.ts";
import { DETAIL_FIELDS, detailPairs, type Details } from "./details.ts";

export * from "./kinds.ts";
export * from "./details.ts";
export * from "./seller.ts";


// Browse tabs. A tab with two kinds shows a small switch inside it (Lease | Share board, Tack | Equipment).
export const TABS = [
  { key: "all", label: "All", kinds: [] as Kind[] },
  { key: "horses", label: "Horses", kinds: ["horse_sale"] as Kind[] },
  { key: "lease", label: "Lease and share", kinds: ["horse_lease", "horse_share"] as Kind[] },
  { key: "rehome", label: "Rehome", kinds: ["rehome"] as Kind[] },
  { key: "stallion", label: "Stallion service", kinds: ["stallion_service"] as Kind[] },
  { key: "tack", label: "Tack", kinds: ["tack", "equipment"] as Kind[] },
  { key: "trailers", label: "Trailers", kinds: ["trailer"] as Kind[] },
  { key: "property", label: "Property", kinds: ["property"] as Kind[] },
] as const;
export type TabKey = (typeof TABS)[number]["key"];
export const tabOf = (kind: Kind | null): TabKey => (kind ? TABS.find((t) => t.kinds.includes(kind))?.key ?? "all" : "all");

export const SEXES = [["mare", "Mare"], ["gelding", "Gelding"], ["stallion", "Stallion"], ["filly", "Filly"], ["colt", "Colt"]] as const;
export const DISCIPLINES = ["Barrel racing", "Pole bending", "Team roping", "Tie-down roping", "Breakaway roping", "Cutting", "Reining", "Ranch", "Trail", "Youth", "Breeding"] as const;
export const BREEDS = ["Quarter Horse", "Paint", "Appaloosa", "Thoroughbred", "Mustang", "Grade"] as const;
export const SORTS = [["new", "Newest"], ["featured", "Featured first"], ["price_low", "Price: low to high"], ["price_high", "Price: high to low"]] as const;
export type Sort = (typeof SORTS)[number][0];
export const PAGE_SIZE = 24;

export type Filters = {
  kind: Kind | null; q: string; breed: string; sex: string; discipline: string; state: string;
  minPrice: number | null; maxPrice: number | null; minAge: number | null; maxAge: number | null; sort: Sort; page: number;
};
export const EMPTY_FILTERS: Filters = { kind: null, q: "", breed: "", sex: "", discipline: "", state: "", minPrice: null, maxPrice: null, minAge: null, maxAge: null, sort: "featured", page: 1 };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").trim();
const clip = (s: string, n: number) => s.replace(/[\u0000-\u001f]/g, "").slice(0, n);
function wholeNumber(v: string, max: number): number | null {
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v && Number.isFinite(n) && n >= 0 ? Math.min(Math.floor(n), max) : null;
}

// Filters live in the address so Back, sharing and saved searches all work.
export function parseFilters(sp: Params): Filters {
  const kind = one(sp.kind);
  const sort = one(sp.sort);
  const state = one(sp.state).toUpperCase();
  const f: Filters = {
    kind: isKind(kind) ? kind : null,
    q: clip(one(sp.q), 80),
    breed: clip(one(sp.breed), 40),
    sex: SEXES.some(([v]) => v === one(sp.sex)) ? one(sp.sex) : "",
    discipline: clip(one(sp.discipline), 40),
    state: /^[A-Z]{2}$/.test(state) ? state : "",
    minPrice: wholeNumber(one(sp.min), 10_000_000),
    maxPrice: wholeNumber(one(sp.max), 10_000_000),
    minAge: wholeNumber(one(sp.min_age), 40),
    maxAge: wholeNumber(one(sp.max_age), 40),
    sort: SORTS.some(([v]) => v === sort) ? (sort as Sort) : "featured",
    page: Math.max(1, Math.min(wholeNumber(one(sp.page), 500) ?? 1, 500)),
  };
  if (f.minPrice != null && f.maxPrice != null && f.minPrice > f.maxPrice) [f.minPrice, f.maxPrice] = [f.maxPrice, f.minPrice];
  if (f.minAge != null && f.maxAge != null && f.minAge > f.maxAge) [f.minAge, f.maxAge] = [f.maxAge, f.minAge];
  return f;
}

// Back to a query string. Defaults are left out so addresses stay short. `patch` changes some values.
export function filtersToQuery(f: Filters, patch: Partial<Filters> = {}): string {
  const x = { ...f, ...patch };
  const p = new URLSearchParams();
  if (x.kind) p.set("kind", x.kind);
  if (x.q) p.set("q", x.q);
  if (x.breed) p.set("breed", x.breed);
  if (x.sex) p.set("sex", x.sex);
  if (x.discipline) p.set("discipline", x.discipline);
  if (x.state) p.set("state", x.state);
  if (x.minPrice != null) p.set("min", String(x.minPrice));
  if (x.maxPrice != null) p.set("max", String(x.maxPrice));
  if (x.minAge != null) p.set("min_age", String(x.minAge));
  if (x.maxAge != null) p.set("max_age", String(x.maxAge));
  if (x.sort !== "featured") p.set("sort", x.sort);
  if (x.page > 1) p.set("page", String(x.page));
  return p.toString();
}

export function marketHref(f: Filters, patch: Partial<Filters> = {}) {
  const q = filtersToQuery(f, { page: 1, ...patch });
  return q ? `/market?${q}` : "/market";
}

// How many filters (besides kind, sort and page) are on: shown on the phone's "Filters" button.
export function activeFilterCount(f: Filters) {
  return [f.q, f.breed, f.sex, f.discipline, f.state].filter(Boolean).length
    + [f.minPrice, f.maxPrice].filter((v) => v != null).length + [f.minAge, f.maxAge].filter((v) => v != null).length;
}

// Arguments for horsegpt.market_search. Prices are whole dollars in the address and cents in the database.
export function searchArgs(f: Filters, limit = PAGE_SIZE) {
  return {
    p_kind: f.kind, p_q: f.q || null, p_breed: f.breed || null, p_sex: f.sex || null, p_discipline: f.discipline || null,
    p_state: f.state || null, p_min_cents: f.minPrice == null ? null : f.minPrice * 100, p_max_cents: f.maxPrice == null ? null : f.maxPrice * 100,
    p_min_age: f.minAge, p_max_age: f.maxAge, p_sort: f.sort, p_limit: limit, p_offset: (f.page - 1) * limit,
  };
}

// The saved-search label: "Horses for sale · Mare · TX · up to $25,000".
export function describeFilters(f: Filters): string {
  const parts: string[] = [f.kind ? KIND_LABEL[f.kind] : "All ads"];
  if (f.q) parts.push(`"${f.q}"`);
  if (f.breed) parts.push(f.breed);
  if (f.sex) parts.push(SEXES.find(([v]) => v === f.sex)?.[1] ?? f.sex);
  if (f.discipline) parts.push(f.discipline);
  if (f.state) parts.push(f.state);
  if (f.minPrice != null && f.maxPrice != null) parts.push(`${usd(f.minPrice * 100)} to ${usd(f.maxPrice * 100)}`);
  else if (f.minPrice != null) parts.push(`from ${usd(f.minPrice * 100)}`);
  else if (f.maxPrice != null) parts.push(`up to ${usd(f.maxPrice * 100)}`);
  if (f.minAge != null && f.maxAge != null) parts.push(`${f.minAge} to ${f.maxAge} years`);
  else if (f.minAge != null) parts.push(`${f.minAge}+ years`);
  else if (f.maxAge != null) parts.push(`up to ${f.maxAge} years`);
  return parts.join(" · ").slice(0, 120);
}

// Saved searches keep the filters (not the page or sort) as JSON.
export function alertFilters(f: Filters) {
  const { page: _page, sort: _sort, ...rest } = f;
  void _page; void _sort;
  return rest;
}
export function filtersFromAlert(j: unknown): Filters {
  const o = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
  const s = (k: string) => (o[k] == null ? undefined : String(o[k]));
  return parseFilters({ kind: s("kind"), q: s("q"), breed: s("breed"), sex: s("sex"), discipline: s("discipline"), state: s("state"),
    min: s("minPrice"), max: s("maxPrice"), min_age: s("minAge"), max_age: s("maxAge"), sort: "new" });
}

// ---------- Money, age, words ----------

export function usd(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: cents % 100 ? 2 : 0 });
}

export const PRICE_MODES = ["fixed", "obo", "call", "free", "auction", "adoption_fee"] as const;
export type PriceMode = (typeof PRICE_MODES)[number];
export const PRICE_MODE_LABEL: Record<PriceMode, string> = {
  fixed: "Set price", obo: "Or best offer", call: "Call for price", free: "Free", auction: "Online auction", adoption_fee: "Adoption fee",
};
// Price choices per kind: rehoming never auctions; leases are a monthly price.
export function priceModesFor(kind: Kind): PriceMode[] {
  if (kind === "rehome") return ["adoption_fee", "free"];
  if (kind === "horse_lease" || kind === "horse_share") return ["fixed", "call"];
  if (kind === "horse_sale") return ["fixed", "obo", "call", "auction"];
  if (kind === "stallion_service") return ["fixed", "call"];
  return ["fixed", "obo", "call", "free"];
}
export const perMonth = (kind: Kind | string) => kind === "horse_lease" || kind === "horse_share";

export function priceLabel(cents: number | null | undefined, mode: string | null | undefined, kind?: string): string {
  if (mode === "call") return "Call for price";
  if (mode === "free") return "Free";
  if (cents == null || !Number.isFinite(Number(cents))) return mode === "auction" ? "Online auction" : "Call for price";
  const base = usd(Number(cents));
  if (mode === "obo") return `${base} or best offer`;
  if (mode === "adoption_fee") return `${base} adoption fee`;
  if (mode === "auction") return `Opens at ${base}`;
  return kind && perMonth(kind) ? `${base} a month` : base;
}

export function ageOf(foalYear: number | null | undefined, now = new Date()): number | null {
  if (!foalYear || foalYear < 1950) return null;
  const age = now.getUTCFullYear() - foalYear;
  return age >= 0 && age < 50 ? age : null;
}
export function ageLabel(foalYear: number | null | undefined, now = new Date()) {
  const a = ageOf(foalYear, now);
  if (a == null) return null;
  return a === 0 ? "Foal" : a === 1 ? "Yearling" : `${a} years`;
}

export const titleWord = (s: string | null | undefined) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : "");

// "8 years · Mare · Quarter Horse" for a card.
export function factsLine(x: { kind?: string; foal_year?: number | null; sex?: string | null; breed?: string | null; color?: string | null }, now = new Date()) {
  if (x.kind && !HORSE_KINDS.includes(x.kind as Kind)) return "";
  return [ageLabel(x.foal_year, now), titleWord(x.sex), x.breed].filter(Boolean).join(" · ");
}
export const placeLine = (x: { city?: string | null; state?: string | null }) => [x.city, x.state].filter(Boolean).join(", ");

export function sinceLabel(iso: string, now = new Date()) {
  const d = (now.getTime() - Date.parse(iso)) / 86_400_000;
  if (!Number.isFinite(d)) return "";
  if (d < 1) return "Today";
  if (d < 2) return "Yesterday";
  if (d < 30) return `${Math.floor(d)} days ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

// For use inside a sentence: "posted 3 days ago", "posted on Nov 16, 2026".
export function sinceWords(iso: string, now = new Date()) {
  const s = sinceLabel(iso, now);
  return /^[A-Z][a-z]{2} \d/.test(s) ? `on ${s}` : s.toLowerCase();
}

export const isFeatured = (featuredUntil: string | null | undefined, now = new Date()) => Boolean(featuredUntil && Date.parse(featuredUntil) > now.getTime());

// ---------- The ad form: plain-word checks (also run on the server) ----------

export type AdInput = {
  kind: Kind; title: string; description: string; price: string; price_mode: string; breed: string; sex: string; color: string;
  foal_year: string; height: string; disciplines: string[]; sire: string; dam: string; city: string; state: string; video_url: string;
  photoCount: number;
};
export type AdErrors = Partial<Record<keyof AdInput | "photos", string>>;

export function checkAd(a: AdInput, publish: boolean, now = new Date()): AdErrors {
  const e: AdErrors = {};
  const t = a.title.trim();
  if (t.length < 3) e.title = "Give the ad a title of at least 3 letters, like the horse's name.";
  else if (t.length > 120) e.title = "Titles can be up to 120 characters.";
  if (a.description.length > 5000) e.description = "The description can be up to 5,000 characters.";
  if (!priceModesFor(a.kind).includes(a.price_mode as PriceMode)) e.price_mode = "Pick how the price works.";
  const needsPrice = ["fixed", "obo", "adoption_fee", "auction"].includes(a.price_mode);
  const price = a.price.replace(/[$,\s]/g, "");
  if (needsPrice && !price) e.price = a.price_mode === "auction" ? "Type the opening bid." : "Type a price, or pick Call for price.";
  else if (price && (!/^\d+(\.\d{1,2})?$/.test(price) || Number(price) > 10_000_000)) e.price = "Type the price in dollars, like 12500.";
  if (a.foal_year) {
    const y = Number(a.foal_year);
    if (!Number.isInteger(y) || y < 1980 || y > now.getUTCFullYear()) e.foal_year = `Type the year foaled, between 1980 and ${now.getUTCFullYear()}.`;
  }
  if (a.height) {
    const h = Number(a.height);
    if (!Number.isFinite(h) || h < 8 || h > 19.3) e.height = "Type the height in hands, like 14.3.";
  }
  if (a.state && !/^[A-Z]{2}$/.test(a.state)) e.state = "Pick a state from the list.";
  if (a.video_url && !/^https:\/\/\S+$/.test(a.video_url.trim())) e.video_url = "Video links must start with https://";
  if (publish) {
    if (!a.state) e.state = "Pick the state the ad is in, so buyers nearby find it.";
    if (a.photoCount < 1 && !["tack", "property", "equipment"].includes(a.kind)) e.photos = "Add at least one photo before you publish. Ads with photos get far more questions.";
  }
  return e;
}

export const priceToCents = (p: string): number | null => {
  const v = p.replace(/[$,\s]/g, "");
  return v && /^\d+(\.\d{1,2})?$/.test(v) ? Math.round(Number(v) * 100) : null;
};

// ---------- "Write my ad" ----------

export type AdFacts = {
  kind: Kind; title: string; breed?: string; sex?: string; color?: string; foal_year?: string | number; height?: string;
  disciplines?: string[]; sire?: string; dam?: string; city?: string; state?: string; notes?: string; details?: Details;
};
export const AD_MAX = 1500;

// The prompt for the chat model. Facts only; the member edits the result before saving.
export function adPrompt(f: AdFacts): string {
  const lines = [
    `Kind of ad: ${KIND_LABEL[f.kind]}`, `Title: ${f.title}`,
    f.breed && `Breed: ${f.breed}`, f.sex && `Sex: ${f.sex}`, f.color && `Color: ${f.color}`, f.foal_year && `Foaled: ${f.foal_year}`,
    f.height && `Height: ${f.height} hands`, f.disciplines?.length && `Disciplines: ${f.disciplines.join(", ")}`,
    f.sire && `Sire: ${f.sire}`, f.dam && `Dam: ${f.dam}`, (f.city || f.state) && `Location: ${placeLine(f)}`,
    ...Object.entries(f.details ?? {}).map(([k, v]) => `${k.replace(/_/g, " ")}: ${typeof v === "boolean" ? (v ? "yes" : "no") : v}`),
    f.notes && `Seller's notes: ${f.notes.slice(0, 1500)}`,
  ].filter(Boolean);
  return lines.join("\n");
}
export const AD_SYSTEM = "You write short, honest classified ads for horses, tack, trailers and horse property. Use only the facts given; never invent "
  + "earnings, health, temperament or show records. Plain words, no emoji, no hype, no exclamation marks, no headings or bullet symbols. "
  + "Two or three short paragraphs, under 150 words. Don't include a price or contact details.";

// Cleans what the model wrote: no markdown, no emoji, capped.
export function cleanAd(text: string): string {
  return text.replace(/\s?\[\d+\]/g, "").replace(/\*\*|__|^#+\s*/gm, "").replace(/^[-*•]\s+/gm, "").replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/\n{3,}/g, "\n\n").trim().slice(0, AD_MAX);
}

// Used when no model is reachable: a plain draft from the facts, so the button never dead-ends.
export function draftAd(f: AdFacts, now = new Date()): string {
  const age = ageLabel(Number(f.foal_year) || null, now);
  const what = [f.color, f.breed, f.sex && f.sex.toLowerCase()].filter(Boolean).join(" ");
  const p: string[] = [];
  if (isHorseKind(f.kind)) {
    const first = `${f.title} is ${what ? (/^[aeiou]/i.test(what) ? "an " : "a ") + what : "a horse"}${age && age !== "Foal" && age !== "Yearling" ? `, ${age.replace(" years", " years old")}` : age ? ` (${age.toLowerCase()})` : ""}${f.height ? `, standing ${f.height} hands` : ""}.`;
    p.push(first);
    if (f.sire || f.dam) p.push(`By ${f.sire || "an unlisted sire"}${f.dam ? ` out of ${f.dam}` : ""}.`);
    if (f.disciplines?.length) p.push(`Suited to ${f.disciplines.join(", ").toLowerCase()}.`);
    if (f.kind === "horse_lease" || f.kind === "horse_share") p.push(`Available to ${f.kind === "horse_share" ? "share" : "lease"}${f.details?.days_per_week ? ` ${f.details.days_per_week} days a week` : ""}${f.details?.terms ? `. ${String(f.details.terms)}` : ""}.`);
    if (f.kind === "rehome") p.push(`Looking for the right home${f.details?.requirements ? `: ${String(f.details.requirements)}` : ""}.`);
  } else {
    p.push(`${f.title}.`);
    const d = detailPairs(f.kind, f.details);
    if (d.length) p.push(d.map(([k, v]) => `${k}: ${v}`).join(". ") + ".");
  }
  if (f.notes) p.push(f.notes.trim());
  if (f.city || f.state) p.push(`Located in ${placeLine(f)}. Visits and questions welcome.`);
  return p.join(" ").replace(/\.\./g, ".").slice(0, AD_MAX);
}

// ---------- "Ask seller" ----------

export type InquiryFacts = { title: string; horse: boolean; disciplines?: string[] };

// The full first message for "Ask seller": the member reads it, changes anything, and taps Send. Facts only, no invented details.
export function draftInquiry(f: InquiryFacts): string {
  const t = f.title.trim() || "this ad";
  if (!f.horse) {
    return [`Hi, is ${t} still available?`, "", "Could you tell me:", "- What condition is it in, and is there any damage or wear?", "- Can you send a few more photos?",
      "- Where can I pick it up, or what would shipping cost?", "", "If it looks right, I'd like to come see it. These days work for me: "].join("\n");
  }
  const events = f.disciplines?.length ? `its record in ${f.disciplines.slice(0, 3).join(", ").toLowerCase()}` : "its event record (shows, runs or results)";
  return [`Hi, is ${t} still available?`, "", "Could you tell me:",
    "- Has the horse had a vet check, and are there any soundness issues?",
    "- How does it haul, clip and load?", `- What is ${events}?`, "",
    "If it all looks right, I'd like to set up a trial ride. These days work for me: "].join("\n");
}

