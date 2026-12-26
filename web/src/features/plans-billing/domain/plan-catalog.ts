// The six plans as the Plans page shows them (every app feature free; plans differ only in AI use), and the checkout gate (renewal consent, seats).
// Pure (no network), unit-tested in tests/unit/plans.test.mjs. Every number (prices, daily questions, AI limits,
// storage) comes from horsegpt.plans, which the Owner edits on the admin panel. No copy of them lives in code:
// when the table can't be read, the Plans page says so instead of showing old numbers.

export type PlanSlug = "free" | "starter" | "plus" | "pro" | "max" | "business";
export type PaidSlug = Exclude<PlanSlug, "free">;
export type Interval = "month" | "year";

export type PlanRow = {
  slug: string; name: string; tagline: string | null;
  price_cents: number | null; yearly_price_cents: number | null;
  per_seat: boolean; price_note: string | null; daily_cap: number; fair_use: boolean;
  recommended: boolean; active: boolean; sort: number;
} & AiLimitRow;

/** The plan's AI limits and storage, columns of horsegpt.plans (change file 20261219042100). */
export type AiLimitRow = {
  /** Of the daily questions, how many may be about a photo or a PDF. */
  photo_pdf_per_day: number;
  /** HorseGPT Deep answers a day; null = every question may use Deep. */
  deep_per_day: number | null;
  /** Uploaded papers the AI reads into your records each day (not counted as questions). */
  paper_reads_per_day: number;
  /** Deep research reports a month (not built yet; shown as "coming"). */
  research_per_month: number;
  model_choice: boolean;
  priority: "none" | "busy" | "first";
  /** Photo and video storage in GB (per seat on Business). */
  storage_gb: number;
};

/** The columns the app reads from horsegpt.plans, in one place. */
export const PLAN_COLUMNS =
  "slug,name,tagline,price_cents,yearly_price_cents,per_seat,price_note,daily_cap,fair_use,recommended,active,sort," +
  "photo_pdf_per_day,deep_per_day,paper_reads_per_day,research_per_month,model_choice,priority,storage_gb";

export type CatalogPlan = {
  slug: PlanSlug; name: string; tagline: string;
  monthlyCents: number | null; yearlyCents: number | null; perSeat: boolean;
  dailyCap: number; fairUse: boolean; recommended: boolean; features: string[];
};

const SLUGS: readonly PlanSlug[] = ["free", "starter", "plus", "pro", "max", "business"];

// Kinnon's pricing model (Dec 16, 2026 03:19 UTC): every app feature is free on every plan. Paid plans only
// raise how much AI a member can use, and those limits are rows in horsegpt.plans.

/** What every member gets on every plan, Free included. Nothing here is ever behind a paid plan. */
export const FREE_FOR_EVERYONE: readonly { area: string; items: string }[] = [
  { area: "Horses", items: "Horse pages, pedigrees, registry lookups, sire stats, co-owners and roles" },
  { area: "Results", items: "Results and standings, add your results, fix wrong records with proof, events and entries" },
  { area: "Barn", items: "Barn care and health records, calendar and reminders, your Today list, barn announcements" },
  { area: "Business", items: "Farm and business pages, the business directory, services, jobs and sponsors" },
  { area: "Buy and sell", items: "Marketplace listings, sales and auction results, breeding and stallions, incentives" },
  { area: "People", items: "Your profile, feed, posts, groups, messages, coaching and lessons" },
  { area: "Files", items: "Upload photos, videos and papers; download or export everything that's yours" },
  { area: "Invites", items: "Invite people and earn when they pay for an AI plan (the invite program, coming soon)" },
];

const n = (v: number) => v.toLocaleString("en-US");

/** The plan's AI limits in plain words, for the Plans page and Stripe product descriptions. */
export function featuresFor(r: Pick<PlanRow, "per_seat" | "daily_cap" | "fair_use"> & AiLimitRow): string[] {
  const each = r.per_seat ? " for each seat" : "";
  const out = [`${n(r.daily_cap)} AI questions a day${r.fair_use ? " (fair use)" : ""}${each}, with sources`];
  out.push(`${n(r.photo_pdf_per_day)} of them about a photo or PDF`);
  out.push(r.deep_per_day === null ? "HorseGPT Deep on every question" : r.deep_per_day > 0 ? `${n(r.deep_per_day)} HorseGPT Deep answers a day` : "HorseGPT Fast answers");
  out.push(`AI reads ${n(r.paper_reads_per_day)} uploaded papers a day into your records`);
  if (r.research_per_month > 0) out.push(`${n(r.research_per_month)} deep research reports a month (coming soon)`);
  if (r.model_choice) out.push("Choose the AI model");
  if (r.priority === "busy") out.push("Ahead of the line when HorseGPT is busy");
  if (r.priority === "first") out.push("First in line when HorseGPT is busy");
  out.push(`${n(r.storage_gb)} GB for photos and videos${each}`);
  if (r.per_seat) out.push("Seats you manage, one bill");
  return out;
}

export function toCatalog(rows: PlanRow[] | null | undefined): CatalogPlan[] {
  return (rows ?? [])
    .filter((r) => r.active && (SLUGS as readonly string[]).includes(r.slug))
    .sort((a, b) => a.sort - b.sort)
    .map((r) => ({
      slug: r.slug as PlanSlug, name: r.name, tagline: r.tagline ?? "",
      monthlyCents: r.price_cents, yearlyCents: r.yearly_price_cents, perSeat: r.per_seat,
      dailyCap: r.daily_cap, fairUse: r.fair_use, recommended: r.recommended,
      features: featuresFor(r),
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

/** The plan name the account menu shows, or null for Free. Reads my_plan() only: the one plan record
 *  (horsegpt.billing_plan_of: Stripe subscription, team seat, plan grant, else Free). */
export function accountPlanName(slug: string | null | undefined, name: string | null | undefined): string | null {
  if (!slug || slug === "free") return null;
  return name ?? slug.charAt(0).toUpperCase() + slug.slice(1);
}
