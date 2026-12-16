// The six plans as the Plans page shows them, and the checkout gate (renewal consent, seats).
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

// What each plan includes, in plain words (from horsegpt.plan_features: chat, history, horse records and
// registry lookup on every plan; photo and PDF questions from Plus up; team seats on Business).
function featuresFor(slug: PlanSlug, cap: number, fairUse: boolean): string[] {
  const q = slug === "business" ? `${cap} questions a day for each seat` : fairUse ? `${cap} questions a day (fair use)` : `${cap} questions a day`;
  const base = [q, "Saved chat history", "Your horses, records and files"];
  if (slug === "free") return base;
  const horse = ["Registry and pedigree lookups", "Results, barn care, calendar and event entries"];
  if (slug === "starter") return [...base, ...horse];
  const files = ["Ask about a photo or a PDF"];
  if (slug === "business") return [...base, ...horse, ...files, "Team seats you manage, one bill"];
  return [...base, ...horse, ...files];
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
