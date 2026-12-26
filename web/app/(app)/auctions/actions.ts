"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeOrigin } from "@features/plans-billing";
import { startCardHold } from "@features/plans-billing/server";
import { auctionLots, createAuction, getAuction, myCardHold, placeBid, type BidResult, type Lot, type NewLot } from "@/lib/data/auctions";
import { bidProblem, dollarsToCents, zonedToIso } from "@/lib/sales/auction";
import { getTz } from "@core/config/tz";

const uuid = (s: unknown) => (typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s) ? s : null);

// Light polling: the open auction page asks for its lots every 5 seconds and after each bid.
export async function refreshLots(auctionId: string): Promise<{ lots: Lot[]; ok: boolean }> {
  const id = uuid(auctionId);
  if (!id) return { lots: [], ok: false };
  const r = await auctionLots(id);
  return { lots: r.rows, ok: r.state === "ok" };
}

export type BidState = { ok: boolean; message: string; result?: BidResult; needsHold?: boolean } | null;

// Places a bid (and an optional top bid the system raises for you). The database checks every rule again.
export async function bidAction(lotId: string, amount: string, max: string, min: number): Promise<BidState> {
  const lot = uuid(lotId);
  if (!lot) return { ok: false, message: "That lot wasn't found." };
  const a = dollarsToCents(amount);
  const m = max.trim() ? dollarsToCents(max) : null;
  if (max.trim() && m == null) return { ok: false, message: "Type your top bid in dollars, or leave it empty." };
  const problem = bidProblem(a, m, Math.max(0, Math.round(min)));
  if (problem) return { ok: false, message: problem };
  const r = await placeBid(lot, a!, m);
  if (!r.ok) return { ok: false, message: r.error, needsHold: r.needsHold };
  return {
    ok: true, result: r.data,
    message: r.data.you_lead ? "Bid placed. You're winning." : "Bid placed, but another bidder's top bid is higher. You've been outbid.",
  };
}

// Opens Stripe's page to hold the bidder's card for this sale. It comes back to the same lot with the amounts still typed.
export async function holdCardAction(auctionId: string, lotNo: number, amount: string, max: string): Promise<{ url?: string; held?: boolean; message?: string }> {
  const { auction, me } = await getAuction(auctionId);
  const hold = await myCardHold(auctionId);
  if (!auction || !me) return { message: "That sale wasn't found." };
  if (!hold || hold.held) return { held: true };
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  const back = new URLSearchParams({ lot: String(Math.round(lotNo)) });
  const [bid, top] = [dollarsToCents(amount), dollarsToCents(max)].map((c) => (c == null ? null : String(Math.round(c / 100))));
  if (bid) back.set("bid", bid);
  if (top) back.set("top", top);
  const url = await startCardHold({
    userId: me, auctionId: auction.id, cents: hold.cents, saleTitle: auction.title,
    returnUrl: `${safeOrigin(`${proto}://${host}`, process.env.APP_ORIGIN)}/auctions/${auction.id}?${back}`,
  });
  return url ? { url } : { message: "Card holds aren't open right now, so bids can't be placed. Try again in a few minutes." };
}

export type HostState = { ok: boolean; message: string; field?: string } | null;

// Hosts an online sale from my active listings. Lots close one minute apart starting at the end time.
export async function hostAuctionAction(_: HostState, f: FormData): Promise<HostState> {
  const title = String(f.get("title") ?? "").trim().slice(0, 120);
  const description = String(f.get("description") ?? "").trim().slice(0, 2000) || null;
  const terms = String(f.get("terms") ?? "").trim().slice(0, 4000);
  const startsRaw = String(f.get("starts_at") ?? "");
  const endsRaw = String(f.get("ends_at") ?? "");
  const tz = await getTz(); // the member's time zone (cookie set by the app shell)
  const starts = zonedToIso(startsRaw, tz);
  const ends = zonedToIso(endsRaw, tz);
  if (title.length < 3) return { ok: false, message: "Give the sale a name (3 characters or more).", field: "title" };
  if (!starts || !ends) return { ok: false, message: "Pick when bidding opens and closes.", field: "starts_at" };
  if (Date.parse(ends) <= Date.parse(starts)) return { ok: false, message: "Bidding has to close after it opens.", field: "ends_at" };
  if (Date.parse(ends) <= Date.now() + 60 * 60_000) return { ok: false, message: "Close bidding at least an hour from now.", field: "ends_at" };
  if (Date.parse(ends) - Date.parse(starts) > 14 * 86_400_000) return { ok: false, message: "Keep bidding open 14 days or less.", field: "ends_at" };
  if (terms.length < 10) return { ok: false, message: "Write the sale terms: payment, pickup, health papers.", field: "terms" };
  if (f.get("agree") !== "on") return { ok: false, message: "Confirm the terms note at the bottom.", field: "agree" };

  const lots: NewLot[] = [];
  for (const id of f.getAll("listing")) {
    const lid = uuid(id);
    if (!lid) continue;
    const opening = dollarsToCents(f.get(`opening_${lid}`));
    const increment = dollarsToCents(f.get(`increment_${lid}`) || "100");
    const reserveRaw = String(f.get(`reserve_${lid}`) ?? "").trim();
    const reserve = reserveRaw ? dollarsToCents(reserveRaw) : null;
    if (opening == null) return { ok: false, message: "Each lot needs an opening bid in dollars.", field: `opening_${lid}` };
    if (increment == null || increment < 1000) return { ok: false, message: "Bid steps have to be at least $10.", field: `increment_${lid}` };
    if (reserveRaw && (reserve == null || reserve < opening)) return { ok: false, message: "A reserve has to be at least the opening bid.", field: `reserve_${lid}` };
    lots.push({ listing_id: lid, opening_cents: opening, increment_cents: increment, reserve_cents: reserve });
  }
  if (!lots.length) return { ok: false, message: "Pick at least one of your listings as a lot.", field: "listing" };
  if (lots.length > 60) return { ok: false, message: "A sale can have up to 60 lots." };

  const r = await createAuction({ title, description, terms, starts_at: starts, ends_at: ends, lots });
  if (!r.ok) return { ok: false, message: r.error };
  redirect(`/auctions/${r.data.id}?hosted=1${r.data.reservesKept ? "" : "&reserves=0"}`);
}
