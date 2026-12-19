import { CAP_ID, DAY_MS, GIFT_AMOUNTS_CENTS, HANDS_MAX, HANDS_MIN } from "../config/caps.ts";
// Shared plain logic for the community screens (fundraisers, jobs, rescue, meet horse people). No server code here.

export const US_STATES = [
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD",
  "MA", "MI", "MN", "MS", "MO", "MT", "NE", "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC",
  "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "DC",
] as const;
export const isState = (s: string) => (US_STATES as readonly string[]).includes(s);

export const DISCIPLINES = [
  "Barrel racing", "Dressage", "Eventing", "Hunter/jumper", "Reining", "Cutting", "Roping", "Ranch riding",
  "Western pleasure", "Trail", "Endurance", "Driving", "Racing", "Pole bending", "Breeding", "Other",
] as const;

export const LOOKING_FOR = [
  ["riding_buddy", "Riding buddy"],
  ["hauling_partner", "Hauling partner"],
  ["barn_friend", "Barn friend"],
] as const;
export type LookingFor = (typeof LOOKING_FOR)[number][0];
export const lookingLabel = (k: string) => LOOKING_FOR.find(([v]) => v === k)?.[1] ?? k;

export const JOB_KINDS = [["job", "Job"], ["working_student", "Working student"]] as const;
export const jobKindLabel = (k: string) => JOB_KINDS.find(([v]) => v === k)?.[1] ?? "Job";

export const SEXES = [["mare", "Mare"], ["gelding", "Gelding"], ["stallion", "Stallion"], ["unknown", "Not sure"]] as const;
export const sexLabel = (k: string) => SEXES.find(([v]) => v === k)?.[1] ?? "";

/** "$1,250" from cents; whole dollars when there are no cents. */
export function money(cents: number): string {
  const d = cents / 100;
  return d.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(d) ? 0 : 2, maximumFractionDigits: 2 });
}

/** Cents from what someone typed ("$1,250", "25", "25.50"). Null if not a positive amount with at most 2 decimals. */
export function parseDollars(input: string): number | null {
  const s = String(input ?? "").trim().replace(/[$,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return cents > 0 ? cents : null;
}

/** Whole percent toward the goal, 0 to 100 (can say 100 when over). */
export function percent(raised: number, goal: number): number {
  if (!(goal > 0) || !(raised > 0)) return 0;
  return Math.min(100, Math.floor((raised / goal) * 100));
}

/** Days left until an end date (YYYY-MM-DD), counting today; null with no end date; 0 when over. */
export function daysLeft(endsOn: string | null, today: string): number | null {
  if (!endsOn) return null;
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${endsOn}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.round((b - a) / DAY_MS) + 1);
}

export function endsLabel(endsOn: string | null, today: string): string | null {
  const d = daysLeft(endsOn, today);
  if (d == null) return null;
  if (d === 0) return "Ended";
  if (d === 1) return "Last day";
  return `${d} days left`;
}

/** Is this Stripe key a test-mode secret key? Money features run only then. */
export const isStripeTestKey = (key: string | undefined | null) => typeof key === "string" && key.startsWith("sk_test_");

/** Quick gift amounts in cents. */
export const GIFT_AMOUNTS = GIFT_AMOUNTS_CENTS;

/** "Weatherford, TX" / "TX" / null. */
export const place = (city: string | null | undefined, state: string | null | undefined) =>
  [city?.trim(), state?.trim()].filter(Boolean).join(", ") || null;

/** Splits "Trail, Ranch riding" into a clean list of up to `max` names. */
export function splitList(input: string, max = 6): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of String(input ?? "").split(/[,;\n]/)) {
    const v = raw.trim().replace(/\s+/g, " ").slice(0, CAP_ID);
    if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.push(v); }
    if (out.length >= max) break;
  }
  return out;
}

/** Hands (e.g. 15.2) from text; null if empty or not a real height (6 to 20 hands, the second digit 0 to 3). */
export function parseHands(input: string): number | null {
  const s = String(input ?? "").trim().replace(/\s*(hh|h)$/i, "");
  if (!/^\d{1,2}(\.[0-3])?$/.test(s)) return null;
  const n = Number(s);
  return n >= HANDS_MIN && n <= HANDS_MAX ? n : null;
}
