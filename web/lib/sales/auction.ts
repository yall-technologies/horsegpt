// Online auction rules shown on screen (the database enforces the same rules in place_bid). Pure.

export const ANTI_SNIPE_MS = 2 * 60_000;
export const ANTI_SNIPE_TEXT = "Bids in the last 2 minutes add 2 minutes.";
/** The same line for the extra time Admin set (auction_overtime_seconds). Empty when late bids add none. */
export function overtimeText(seconds: number): string {
  if (seconds <= 0) return "";
  const [n, unit] = seconds % 60 ? [seconds, "seconds"] : [seconds / 60, seconds === 60 ? "minute" : "minutes"];
  return `Bids in the last ${n} ${unit} add ${n} ${unit}.`;
}
export const NO_PAYMENT_TEXT = "HorseGPT doesn't take payment; you pay the seller directly.";

export type LotState = {
  opening_cents: number; increment_cents: number; current_cents: number | null; bid_count: number;
  ends_at: string | null; status: string; reserve_met: boolean | null; you_lead: boolean; you_bid: boolean;
};

// The lowest bid the lot takes now: the opening bid when nobody has bid, otherwise current + increment.
export function nextMinimum(l: Pick<LotState, "opening_cents" | "increment_cents" | "current_cents" | "bid_count">): number {
  const inc = l.increment_cents > 0 ? l.increment_cents : 10_000;
  if (!l.bid_count || l.current_cents == null) return Math.max(100, l.opening_cents);
  return l.current_cents + inc;
}

export type Standing = "winning" | "outbid" | "none";
export function standingOf(l: Pick<LotState, "you_lead" | "you_bid">): Standing {
  if (l.you_lead) return "winning";
  return l.you_bid ? "outbid" : "none";
}

export function isOpen(l: Pick<LotState, "status" | "ends_at">, now: number): boolean {
  if (l.status !== "open") return false;
  const end = l.ends_at ? Date.parse(l.ends_at) : NaN;
  return Number.isFinite(end) && end > now;
}

// "2d 4h", "3h 12m", "4m 09s", "38s", or "Ended". Seconds always show under an hour.
export function countdown(endsAt: string | null, now: number): string {
  const end = endsAt ? Date.parse(endsAt) : NaN;
  if (!Number.isFinite(end)) return "No end time";
  let s = Math.floor((end - now) / 1000);
  if (s <= 0) return "Ended";
  const d = Math.floor(s / 86_400); s -= d * 86_400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s -= m * 60;
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

export const inSnipeWindow = (endsAt: string | null, now: number, windowMs = ANTI_SNIPE_MS) => {
  const end = endsAt ? Date.parse(endsAt) : NaN;
  return Number.isFinite(end) && end > now && end - now <= windowMs;
};

// Dollars typed by a member ("12,500", "$12500.00") to whole cents. Null when it isn't a positive amount.
export function dollarsToCents(s: unknown): number | null {
  const t = String(s ?? "").replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const c = Math.round(Number(t) * 100);
  return c > 0 && c <= 100_000_000_00 ? c : null;
}

// Checks a bid before it is sent (the database checks again). Returns a plain-words problem or null.
export function bidProblem(amount: number | null, max: number | null, min: number): string | null {
  if (amount == null) return "Type a bid in dollars.";
  if (amount < min) return `The lowest bid now is $${(min / 100).toLocaleString("en-US")}.`;
  if (max != null && max < amount) return "Your top (max) bid can't be lower than your bid.";
  return null;
}

export type AuctionPhase = "live" | "upcoming" | "closed" | "draft";
export function phaseOf(a: { status: string; starts_at: string | null; ends_at: string | null }, now: number): AuctionPhase {
  if (a.status === "draft") return "draft";
  if (a.status === "closed" || a.status === "cancelled") return "closed";
  const start = a.starts_at ? Date.parse(a.starts_at) : NaN;
  const end = a.ends_at ? Date.parse(a.ends_at) : NaN;
  if (Number.isFinite(end) && end <= now) return "closed";
  if (Number.isFinite(start) && start > now) return "upcoming";
  return "live";
}

// Lots close one minute apart (lot 1 at the sale's end time), so bidders can follow them one by one.
export function staggeredEnd(endsAt: string, index: number, gapMinutes = 1): string {
  return new Date(Date.parse(endsAt) + index * gapMinutes * 60_000).toISOString();
}

// Minutes a time zone is ahead of UTC at a moment (Chicago in December: -360).
export function tzOffsetMinutes(ms: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60_000);
}

// A wall-clock time typed in a datetime-local box ("2026-12-19T19:00"), in the member's time zone, to UTC ISO.
export function zonedToIso(local: string, tz: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const guess = Date.parse(`${local}:00Z`);
  if (!Number.isFinite(guess)) return null;
  let ms = guess - tzOffsetMinutes(guess, tz) * 60_000;
  ms = guess - tzOffsetMinutes(ms, tz) * 60_000; // second pass settles days when clocks change
  return new Date(ms).toISOString();
}

// UTC moment to the datetime-local value in a time zone.
export function isoToZonedInput(ms: number, tz: string): string {
  return new Date(ms + tzOffsetMinutes(ms, tz) * 60_000).toISOString().slice(0, 16);
}
