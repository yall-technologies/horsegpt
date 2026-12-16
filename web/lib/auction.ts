// Online auction rules (bids, soft close, reserve), shared by the screens and the unit tests.
// The database function horsegpt.auction_place_bid enforces the same rules, so a changed client can't cheat;
// keep both in step (supabase/migrations/20261216330000_horsegpt_events_extra.sql). No money changes hands here:
// winner and seller settle up themselves.

export type LotRules = {
  status: "active" | "cancelled" | "closed";
  sellerId: string;
  startsAt: string;            // ISO
  endsAt: string;              // ISO, moves later on late bids (soft close)
  originalEndsAt: string;      // ISO, as listed
  startingCents: number;
  incrementCents: number;
  reserveCents: number | null;
  highBidCents: number | null;
  highBidderId: string | null;
  bidCount: number;
  softCloseMinutes: number;    // a bid this close to the end...
  extendMinutes: number;       // ...pushes the end to now + this
};

export type Phase = "upcoming" | "open" | "ended" | "cancelled";

export const MAX_BID_CENTS = 1_000_000_000; // $10,000,000
export const MAX_EXTENSION_HOURS = 24;      // soft close never runs past the listed end + 24 hours
export const MIN_INCREMENT_CENTS = 100;

export function phase(lot: Pick<LotRules, "status" | "startsAt" | "endsAt">, now: Date): Phase {
  if (lot.status === "cancelled") return "cancelled";
  if (lot.status === "closed") return "ended";
  const t = now.getTime();
  if (t < Date.parse(lot.startsAt)) return "upcoming";
  if (t >= Date.parse(lot.endsAt)) return "ended";
  return "open";
}

/** The lowest bid that is accepted now. */
export function minNextBid(lot: Pick<LotRules, "highBidCents" | "startingCents" | "incrementCents">): number {
  return lot.highBidCents == null ? lot.startingCents : lot.highBidCents + lot.incrementCents;
}

export const reserveMet = (lot: Pick<LotRules, "reserveCents" | "highBidCents">) =>
  lot.reserveCents == null || (lot.highBidCents != null && lot.highBidCents >= lot.reserveCents);

export type BidCheck =
  | { ok: true; endsAt: string; extended: boolean }
  | { ok: false; code: "not_open" | "own_lot" | "already_high" | "too_low" | "too_high" | "bad_amount"; message: string };

/** Same checks, same order as the database. */
export function checkBid(lot: LotRules, bidderId: string, amountCents: number, now: Date): BidCheck {
  if (!Number.isInteger(amountCents) || amountCents <= 0) return { ok: false, code: "bad_amount", message: "Type a dollar amount." };
  const p = phase(lot, now);
  if (p !== "open") return { ok: false, code: "not_open", message: p === "upcoming" ? "Bidding hasn't started yet." : "Bidding has closed on this lot." };
  if (bidderId === lot.sellerId) return { ok: false, code: "own_lot", message: "You can't bid on your own lot." };
  if (lot.highBidderId === bidderId) return { ok: false, code: "already_high", message: "You're already the high bidder." };
  const min = minNextBid(lot);
  if (amountCents < min) return { ok: false, code: "too_low", message: `The lowest bid now is ${dollars(min)}.` };
  if (amountCents > MAX_BID_CENTS) return { ok: false, code: "too_high", message: `Bids top out at ${dollars(MAX_BID_CENTS)} here.` };
  return { ok: true, ...softClose(lot, now) };
}

/** A bid in the last softCloseMinutes pushes the end to now + extendMinutes (capped). */
export function softClose(lot: Pick<LotRules, "endsAt" | "originalEndsAt" | "softCloseMinutes" | "extendMinutes">, now: Date): { endsAt: string; extended: boolean } {
  const end = Date.parse(lot.endsAt);
  const t = now.getTime();
  if (lot.softCloseMinutes <= 0 || end - t > lot.softCloseMinutes * 60_000) return { endsAt: lot.endsAt, extended: false };
  const cap = Date.parse(lot.originalEndsAt) + MAX_EXTENSION_HOURS * 3_600_000;
  const next = Math.min(Math.max(end, t + lot.extendMinutes * 60_000), cap);
  return next > end ? { endsAt: new Date(next).toISOString(), extended: true } : { endsAt: lot.endsAt, extended: false };
}

/** Who won once bidding ended: the high bidder, if the reserve was met. */
export function outcome(lot: LotRules, now: Date): { state: "open" | "upcoming" | "sold" | "no_sale" | "no_bids" | "cancelled"; winnerId: string | null } {
  const p = phase(lot, now);
  if (p === "cancelled") return { state: "cancelled", winnerId: null };
  if (p === "open" || p === "upcoming") return { state: p, winnerId: null };
  if (lot.highBidderId == null) return { state: "no_bids", winnerId: null };
  return reserveMet(lot) ? { state: "sold", winnerId: lot.highBidderId } : { state: "no_sale", winnerId: null };
}

// ---------- listing a lot ----------

export type LotInput = { title: string; startingCents: number | null; incrementCents: number | null; reserveCents: number | null; startsAt: string; endsAt: string };

/** Problems with a new lot, in plain words (empty = fine). */
export function lotProblems(l: LotInput, now: Date): string[] {
  const out: string[] = [];
  if (l.title.trim().length < 3) out.push("Give the lot a title.");
  if (l.startingCents == null || l.startingCents < 100) out.push("Starting bid must be at least $1.");
  if (l.incrementCents == null || l.incrementCents < MIN_INCREMENT_CENTS) out.push("Bid step must be at least $1.");
  if (l.reserveCents != null && l.startingCents != null && l.reserveCents < l.startingCents) out.push("Reserve can't be below the starting bid.");
  if ((l.startingCents ?? 0) > MAX_BID_CENTS || (l.reserveCents ?? 0) > MAX_BID_CENTS) out.push(`Amounts top out at ${dollars(MAX_BID_CENTS)}.`);
  const s = Date.parse(l.startsAt), e = Date.parse(l.endsAt);
  if (!Number.isFinite(s) || !Number.isFinite(e)) out.push("Pick when bidding starts and ends.");
  else {
    if (e <= s) out.push("Bidding must end after it starts.");
    if (e - s < 3_600_000) out.push("Run bidding for at least an hour.");
    if (e - s > 30 * 86_400_000) out.push("Run bidding for 30 days at most.");
    if (e <= now.getTime()) out.push("The end time is in the past.");
  }
  return out;
}

// ---------- words ----------

export function dollars(cents: number | null): string {
  if (cents == null) return "—";
  const whole = cents % 100 === 0;
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
}

/** "$1,250" / "1250.50" / "1,250" -> cents; null when it isn't a dollar amount. */
export function parseDollars(s: string): number | null {
  const t = s.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

/** "3d 4h", "2h 05m", "4m 09s", "ended". */
export function timeLeft(endsAt: string, now: Date): string {
  const ms = Date.parse(endsAt) - now.getTime();
  if (ms <= 0) return "ended";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}

/** Quick-bid buttons: the minimum and the next two steps. */
export const quickBids = (lot: Pick<LotRules, "highBidCents" | "startingCents" | "incrementCents">) => {
  const m = minNextBid(lot);
  return [m, m + lot.incrementCents, m + 2 * lot.incrementCents];
};

/** Database error code -> words for the bidder. */
export function bidErrorWords(message: string | undefined): string {
  const m = message ?? "";
  if (m.includes("HG_AUCTION_NOT_OPEN")) return "Bidding isn't open on this lot.";
  if (m.includes("HG_AUCTION_OWN_LOT")) return "You can't bid on your own lot.";
  if (m.includes("HG_AUCTION_ALREADY_HIGH")) return "You're already the high bidder.";
  const low = /HG_AUCTION_TOO_LOW: (\d+)/.exec(m);
  if (low) return `Someone bid first. The lowest bid now is ${dollars(Number(low[1]))}.`;
  if (m.includes("HG_AUCTION_TOO_HIGH")) return `Bids top out at ${dollars(MAX_BID_CENTS)} here.`;
  if (m.includes("HG_RATE_LIMIT")) return "That's a lot of bids in a row. Wait a minute and try again.";
  return "That bid didn't go through. Check your signal and try again.";
}
