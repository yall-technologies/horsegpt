// Shared by Plans and Billing (the plans page) and Invites (the invite message): what HorseGPT replaces and what that costs.
// "What each plan replaces": the cheapest paid plan in each category of app that horse people pay for
// today, next to HorseGPT. Pure data and arithmetic (no network), unit-tested in tests/unit/plans.test.mjs.
//
// Every price below comes from the HorseGPT sources sheet (US App Store or the vendor's own pricing page,
// checked Dec 16, 2026). Do not add, round or estimate prices here: change the sheet first, then this file.

const BARE_12 = 12;
const BARE_199 = 199;
const BARE_299 = 299;
const BARE_499 = 499;
const BARE_600 = 600;
const BARE_1999 = 1999;
export const SOURCES_SHEET_URL =
  "https://docs.google.com/spreadsheets/d/1WPToRo4LrG5YbuxZ82Ge1c5vXEPwKPNU2F4NyJkKuuk/edit";
export const PRICES_CHECKED = "prices checked Dec 16, 2026";

export type ReplaceKey = "results" | "pedigree" | "barn" | "calendar" | "events" | "social" | "chat";

export type ReplaceItem = {
  key: ReplaceKey;
  /** The area of HorseGPT that does this job. */
  category: string;
  /** The app and its cheapest paid plan. */
  app: string;
  plan: string;
  /** What it costs a month, in cents. A yearly-only plan shows its yearly price divided by 12 (to the cent below). */
  monthlyCents: number;
  /** What it costs a year, in cents (12 x monthly, or the yearly price when the app only sells yearly). */
  yearlyCents: number;
  /** Shown under the row when there is something to add, e.g. a rodeo app or the better-known chat app. */
  note?: string;
  /** Where the price came from: the vendor's own price page or App Store listing (also in the sources sheet). */
  sourceName: string;
  sourceChecked: string;
  sourceUrl: string;
};

const src = (vendor: string, url: string) => ({ sourceName: vendor, sourceChecked: PRICES_CHECKED, sourceUrl: url });

export const REPLACES: readonly ReplaceItem[] = [
  { key: "results", category: "Show and race results", app: "Equibase Today's Racing", plan: "Premium",
    monthlyCents: 299, yearlyCents: BARE_299 * BARE_12, note: "For rodeo results the cheapest option is $4.99 a month (for example Apex Roper Pro).",
    ...src("Equibase", "https://apps.apple.com/us/app/equibase/id453573402") },
  { key: "pedigree", category: "Pedigrees", app: "Sirely", plan: "My Horses",
    monthlyCents: 333, yearlyCents: 4000, note: "Sold by the year: $40 a year.", ...src("Sirely", "https://sirelyequine.com/#pricing") },
  { key: "barn", category: "Barn care records", app: "Stable Secretary", plan: "Go! Personal",
    monthlyCents: 199, yearlyCents: BARE_199 * BARE_12, ...src("Stable Secretary", "https://stablesecretary.com/stablesecretary-go-plans/") },
  { key: "calendar", category: "Calendar and to-dos", app: "Trello", plan: "Standard",
    monthlyCents: 600, yearlyCents: BARE_600 * BARE_12, ...src("Trello", "https://trello.com/pricing") },
  { key: "events", category: "Event entries", app: "Showing Mobile", plan: "Fan",
    monthlyCents: 499, yearlyCents: BARE_499 * BARE_12, ...src("Showing Mobile", "https://apps.apple.com/us/app/showing-mobile/id6762475258") },
  { key: "social", category: "Horse social network", app: "Lead Change", plan: "Premium",
    monthlyCents: 1999, yearlyCents: BARE_1999 * BARE_12, ...src("Lead Change", "https://apps.apple.com/us/app/lead-change/id6775166734") },
  { key: "chat", category: "AI chat", app: "Gemini", plan: "AI Plus",
    monthlyCents: 499, yearlyCents: BARE_499 * BARE_12, note: "ChatGPT Plus is $19.99 a month on the App Store.", ...src("Gemini", "https://gemini.google/subscriptions/") },
];

export function totalMonthlyCents(items: readonly ReplaceItem[] = REPLACES): number {
  return items.reduce((n, i) => n + i.monthlyCents, 0);
}
export function totalYearlyCents(items: readonly ReplaceItem[] = REPLACES): number {
  return items.reduce((n, i) => n + i.yearlyCents, 0);
}

/** "$44.28". Whole dollars keep their cents ("$8.00") only when asked. */
export function usd(cents: number, opts: { cents?: boolean } = {}): string {
  const whole = cents % 100 === 0 && !opts.cents;
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2 })}`;
}

// Which areas a plan covers. Every app feature is free on every plan (Kinnon, Dec 16, 2026), so Free covers
// every area. Only AI chat is limited on Free (3 questions a day); paid plans raise the AI limits.
export type Coverage = "yes" | "limited" | "no";
export function coverage(plan: string, key: ReplaceKey): Coverage {
  if (plan === "free" && key === "chat") return "limited";
  return "yes";
}
export function coveredItems(plan: string): ReplaceItem[] {
  return REPLACES.filter((i) => coverage(plan, i.key) === "yes");
}

/** Simple arithmetic only: the apps' monthly total minus the HorseGPT price. Positive = HorseGPT costs less. */
export function monthlyDifferenceCents(horsegptMonthlyCents: number, items: readonly ReplaceItem[] = REPLACES): number {
  return totalMonthlyCents(items) - horsegptMonthlyCents;
}

/** One line for the invite message and the plans page. */
export function replacesOneLiner(): string {
  return `The horse apps HorseGPT replaces cost ${usd(totalMonthlyCents(), { cents: true })} a month together (${PRICES_CHECKED}). Everything in HorseGPT is free; you pay only if you want more AI.`;
}

/** The "Earn from invites" short block, as plain text (the invite message) — the page renders its own version. */
export const INVITE_EARN_TEXT =
  "HorseGPT members earn when people they invite pay for an AI plan, through the invite program. Earnings: coming soon.";
