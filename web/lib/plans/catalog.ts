// The six plans as the Plans page shows them (every app feature free; plans differ only in AI use), and the checkout gate (renewal consent, seats).
// Pure (no network), unit-tested in tests/unit/plans.test.mjs. Prices come from horsegpt.plans; the
// defaults below are the same rows the migrations seed (20261216150000 + 20261216180000), used only
// when the table can't be read.

export type PlanSlug = "free" | "starter" | "plus" | "pro" | "max" | "business";
export type PaidSlug = Exclude<PlanSlug, "free">;
export type Interval = "month" | "year";

export type PlanRow = {
  slug: string; name: string; tagline: string | null;
  price_cents: number | null; yearly_price_cents: number | null;
  per_seat: boolean; price_note: string | null; daily_cap: number; fair_use: boolean;
  recommended: boolean; active: boolean; sort: number;
};

export type CatalogPlan = {
  slug: PlanSlug; name: string; tagline: string;
  monthlyCents: number | null; yearlyCents: number | null; perSeat: boolean;
  dailyCap: number; fairUse: boolean; recommended: boolean; features: string[];
};

export const DEFAULT_PLAN_ROWS: PlanRow[] = [
  { slug: "free", name: "Free", tagline: "Try HorseGPT with a few questions a day.", price_cents: 0, yearly_price_cents: 0, per_seat: false, price_note: null, daily_cap: 3, fair_use: false, recommended: false, active: true, sort: 10 },
  { slug: "starter", name: "Starter", tagline: "For riders who ask a question most days.", price_cents: 800, yearly_price_cents: 8000, per_seat: false, price_note: null, daily_cap: 30, fair_use: false, recommended: false, active: true, sort: 20 },
  { slug: "plus", name: "Plus", tagline: "For riders, owners and breeders who use HorseGPT every day.", price_cents: 2000, yearly_price_cents: 20000, per_seat: false, price_note: null, daily_cap: 100, fair_use: false, recommended: true, active: true, sort: 30 },
  { slug: "pro", name: "Pro", tagline: "For trainers and busy barns.", price_cents: 10000, yearly_price_cents: 100000, per_seat: false, price_note: null, daily_cap: 300, fair_use: false, recommended: false, active: true, sort: 40 },
  { slug: "max", name: "Max", tagline: "For the heaviest users (fair use).", price_cents: 20000, yearly_price_cents: 200000, per_seat: false, price_note: null, daily_cap: 600, fair_use: true, recommended: false, active: true, sort: 50 },
  { slug: "business", name: "Business", tagline: "For farms and businesses with a team.", price_cents: 2500, yearly_price_cents: 25000, per_seat: true, price_note: "Per seat", daily_cap: 100, fair_use: false, recommended: false, active: true, sort: 60 },
];

const SLUGS: readonly PlanSlug[] = ["free", "starter", "plus", "pro", "max", "business"];

// Kinnon's pricing model (Dec 16, 2026 03:19 UTC): every app feature is free on every plan. Paid plans only
// raise how much AI a member can use. Limits marked PICK in the sources sheet tab "AI limits per plan (Dec 16)"
// (1WPafDcfvDx1RKgA9hn-kk_5guUj03ey_NwNuFrax7_8) are Claude's picks; change them there first, then here.
export type AiLimits = {
  /** Of the daily questions, how many may be about a photo or a PDF. */
  photoPdfPerDay: number;
  /** HorseGPT Deep answers a day; "all" = every question may use Deep. */
  deepPerDay: number | "all";
  /** Uploaded papers the AI reads into your records each day (not counted as questions). */
  paperReadsPerDay: number;
  /** Deep research reports a month (not built yet; shown as "coming"). */
  researchPerMonth: number;
  modelChoice: boolean;
  priority: "none" | "busy" | "first";
};

export const AI_LIMITS: Record<PlanSlug, AiLimits> = {
  free: { photoPdfPerDay: 1, deepPerDay: 0, paperReadsPerDay: 10, researchPerMonth: 0, modelChoice: false, priority: "none" },
  starter: { photoPdfPerDay: 5, deepPerDay: 10, paperReadsPerDay: 25, researchPerMonth: 2, modelChoice: false, priority: "none" },
  plus: { photoPdfPerDay: 25, deepPerDay: "all", paperReadsPerDay: 100, researchPerMonth: 10, modelChoice: true, priority: "none" },
  pro: { photoPdfPerDay: 100, deepPerDay: "all", paperReadsPerDay: 300, researchPerMonth: 50, modelChoice: true, priority: "busy" },
  max: { photoPdfPerDay: 200, deepPerDay: "all", paperReadsPerDay: 600, researchPerMonth: 150, modelChoice: true, priority: "first" },
  business: { photoPdfPerDay: 25, deepPerDay: "all", paperReadsPerDay: 100, researchPerMonth: 10, modelChoice: true, priority: "none" },
};

/** Photo and video storage per plan, in GB (Kinnon, Dec 16, 2026). Business is per seat. */
export const STORAGE_GB: Record<PlanSlug, number> = { free: 5, starter: 25, plus: 100, pro: 500, max: 1000, business: 100 };

/** What every member gets on every plan, Free included. Nothing here is ever behind a paid plan. */
export const FREE_FOR_EVERYONE: readonly { area: string; items: string }[] = [
  { area: "Horses", items: "Horse pages, pedigrees, registry lookups, sire stats, co-owners and roles" },
  { area: "Results", items: "Results and standings, add your results, fix wrong records with proof, events and entries" },
  { area: "Barn", items: "Barn care and health records, calendar and reminders, your Today list, barn announcements" },
  { area: "Business", items: "Farm and business pages, the business directory, services, jobs and sponsors" },
  { area: "Buy and sell", items: "Marketplace listings, sales and auction results, breeding and stallions, incentives" },
  { area: "People", items: "Your profile, feed, posts, groups, messages, coaching and lessons" },
  { area: "Files", items: "Upload photos, videos and papers; download or export everything that's yours" },
  { area: "Invites", items: "Invite people and earn when they pay for an AI plan (Yalls Affiliates, coming soon)" },
];

const n = (v: number) => v.toLocaleString("en-US");

/** The plan's AI limits in plain words, for the Plans page and Stripe product descriptions. */
export function featuresFor(slug: PlanSlug, cap: number, fairUse: boolean): string[] {
  const a = AI_LIMITS[slug];
  const each = slug === "business" ? " for each seat" : "";
  const out = [`${n(cap)} AI questions a day${fairUse ? " (fair use)" : ""}${each}, with sources`];
  out.push(`${n(a.photoPdfPerDay)} of them about a photo or PDF`);
  out.push(a.deepPerDay === "all" ? "HorseGPT Deep on every question" : a.deepPerDay > 0 ? `${n(a.deepPerDay)} HorseGPT Deep answers a day` : "HorseGPT Fast answers");
  out.push(`AI reads ${n(a.paperReadsPerDay)} uploaded papers a day into your records`);
  if (a.researchPerMonth > 0) out.push(`${n(a.researchPerMonth)} deep research reports a month (coming soon)`);
  if (a.modelChoice) out.push("Choose the AI model");
  if (a.priority === "busy") out.push("Ahead of the line when HorseGPT is busy");
  if (a.priority === "first") out.push("First in line when HorseGPT is busy");
  out.push(`${n(STORAGE_GB[slug])} GB for photos and videos${each}`);
  if (slug === "business") out.push("Seats you manage, one bill");
  return out;
}

export function toCatalog(rows: PlanRow[] | null | undefined): CatalogPlan[] {
  const use = rows && rows.length ? rows : DEFAULT_PLAN_ROWS;
  return use
    .filter((r) => r.active && (SLUGS as readonly string[]).includes(r.slug))
    .sort((a, b) => a.sort - b.sort)
    .map((r) => ({
      slug: r.slug as PlanSlug, name: r.name, tagline: r.tagline ?? "",
      monthlyCents: r.price_cents, yearlyCents: r.yearly_price_cents, perSeat: r.per_seat,
      dailyCap: r.daily_cap, fairUse: r.fair_use, recommended: r.recommended,
      features: featuresFor(r.slug as PlanSlug, r.daily_cap, r.fair_use),
    }));
}

/** Price for one interval, in cents (per seat on Business). null = price not set yet (cannot be bought). */
export function priceFor(p: Pick<CatalogPlan, "monthlyCents" | "yearlyCents">, interval: Interval): number | null {
  return interval === "year" ? p.yearlyCents : p.monthlyCents;
}

/** The exact renewal wording shown next to the box. Its SHA-256 goes to the server with the checkout. */
export function consentText(interval: Interval): string {
  return `Renews every ${interval === "year" ? "year" : "month"} until you cancel. Cancel any time in Manage billing.`;
}

export const MAX_SEATS = 500;

/** Parses the seat box. Whole numbers 1 to 500 only. */
export function parseSeats(v: string | number): number | null {
  const n = typeof v === "number" ? v : /^\s*\d+\s*$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= MAX_SEATS ? n : null;
}

export type GateInput = { plan: PlanSlug; interval: Interval; seats: string | number; consent: boolean; price: number | null; current?: PlanSlug };
export type GateResult =
  | { ok: true; plan: PaidSlug; interval: Interval; seats: number }
  | { ok: false; field: "plan" | "seats" | "consent"; error: string };

/** The checkout gate: nothing goes to Stripe until the renewal box is ticked (it starts unticked). */
export function checkoutGate(i: GateInput): GateResult {
  if (i.plan === "free") return { ok: false, field: "plan", error: "Free needs no checkout. Pick a paid plan." };
  if (i.current && i.current === i.plan) return { ok: false, field: "plan", error: "You're already on this plan." };
  if (i.price == null) return { ok: false, field: "plan", error: "This plan's price isn't set yet, so it can't be bought today." };
  const seats = i.plan === "business" ? parseSeats(i.seats) : 1;
  if (seats == null) return { ok: false, field: "seats", error: `Type a number of seats from 1 to ${MAX_SEATS}.` };
  if (i.consent !== true) return { ok: false, field: "consent", error: "Tick the box to agree to renewal before you continue." };
  return { ok: true, plan: i.plan, interval: i.interval, seats };
}

/** Total for the order summary: price x seats. */
export function orderTotalCents(price: number, seats: number): number {
  return price * seats;
}

/** The plan name the account menu shows, or null for Free. A paid subscription/seat wins, else accounts.plan_code. */
export function accountPlanName(subSlug: string | null | undefined, subName: string | null | undefined, planCode: string | null | undefined): string | null {
  if (subSlug && subSlug !== "free") return subName ?? DEFAULT_PLAN_ROWS.find((r) => r.slug === subSlug)?.name ?? null;
  if (planCode && planCode !== "free") return DEFAULT_PLAN_ROWS.find((r) => r.slug === planCode)?.name ?? null;
  return null;
}
