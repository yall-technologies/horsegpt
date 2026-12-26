import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { staggeredEnd } from "@/lib/sales/auction";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";

// Online auctions. Contract: Wave 4 contract Doc https://docs.google.com/document/d/1W9c1COi9jnZBxIAjaYGAV7Vc1Z_AXrfth4AJ_u8CFtA section B: tables auctions, auction_lots, auction_bids;
// rpc auction_lots_view(p_auction), place_bid(p_lot, p_amount_cents, p_max_cents). Bids are offers between
// members: no money moves in HorseGPT. Bidders are never named (the host sees "Bidder 3").
// Reserve prices live in horsegpt_lockbox.auction_reserves; members only ever see reserve_met.
// The host sets a lot's reserve with rpc auction_lot_set_reserve(p_lot uuid, p_reserve_cents bigint).

export type Auction = {
  id: string; host_id: string; profile_id: string | null; title: string; description: string | null; starts_at: string | null;
  ends_at: string | null; status: "draft" | "live" | "closed" | "cancelled"; terms: string | null; buyer_premium_pct: number | null; created_at: string;
  lot_count?: number;
};
export type Lot = {
  lot_id: string; lot_no: number; listing_id: string | null; title: string; photo_url: string | null; opening_cents: number; increment_cents: number;
  current_cents: number | null; bid_count: number; ends_at: string | null; status: string; reserve_met: boolean | null; has_reserve: boolean;
  you_lead: boolean; you_bid: boolean; your_max_cents: number | null;
};
export type Result<T> = { ok: true; data: T } | { ok: false; error: string; missing?: boolean; needsHold?: boolean };

const AUCTION_COLS = "id,host_id,profile_id,title,description,starts_at,ends_at,status,terms,buyer_premium_pct,created_at";
const uuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
// Bucket that holds listing photos (market thread). A full https URL in the row is used as it is.
const LISTING_BUCKET = "listings";

export async function listAuctions(): Promise<Loaded<Auction> & { me: string | null }> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  const r = await loadRows<Auction>(sb.from("auctions").select(AUCTION_COLS).in("status", ["live", "closed", "draft"]).order("ends_at", { ascending: true }).limit(100));
  // Drafts are only shown to their host (row security already hides other members' drafts).
  const rows = r.rows.filter((a) => a.status !== "draft" || a.host_id === u.user?.id);
  if (r.state !== "ok" || !rows.length) return { ...r, rows, me: u.user?.id ?? null };
  const lots = await loadRows<{ auction_id: string }>(sb.from("auction_lots").select("auction_id").in("auction_id", rows.map((a) => a.id)).limit(2000));
  const count = new Map<string, number>();
  for (const l of lots.rows) count.set(l.auction_id, (count.get(l.auction_id) ?? 0) + 1);
  return { rows: rows.map((a) => ({ ...a, lot_count: count.get(a.id) ?? 0 })), state: "ok", me: u.user?.id ?? null };
}

export async function getAuction(id: string): Promise<{ auction: Auction | null; state: Loaded<Auction>["state"]; me: string | null }> {
  if (!uuid(id)) return { auction: null, state: "ok", me: null };
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  const r = await loadRows<Auction>(sb.from("auctions").select(AUCTION_COLS).eq("id", id).limit(1));
  return { auction: r.rows[0] ?? null, state: r.state, me: u.user?.id ?? null };
}

type LotRow = Partial<Lot> & { id?: string; lot_id?: string; photo_path?: string | null; listing_title?: string | null; reserve_met?: boolean | null };

export async function auctionLots(auctionId: string): Promise<Loaded<Lot>> {
  if (!uuid(auctionId)) return { rows: [], state: "ok" };
  const sb = await supabaseServer();
  const r = await loadRows<LotRow>(sb.rpc("auction_lots_view", { p_auction: auctionId }));
  if (r.state !== "ok") return { rows: [], state: r.state };
  const paths = r.rows.map((l) => l.photo_path).filter((p): p is string => Boolean(p) && !/^https:\/\//.test(p as string));
  const signed = new Map<string, string>();
  if (paths.length) {
    try {
      const { data } = await sb.storage.from(LISTING_BUCKET).createSignedUrls(paths, 900);
      for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl);
    } catch { /* photos are optional */ }
  }
  const rows: Lot[] = r.rows.map((l) => ({
    lot_id: String(l.lot_id ?? l.id ?? ""), lot_no: Number(l.lot_no ?? 0), listing_id: l.listing_id ?? null,
    title: l.title ?? l.listing_title ?? "Untitled lot",
    photo_url: l.photo_url ?? (l.photo_path ? (/^https:\/\//.test(l.photo_path) ? l.photo_path : signed.get(l.photo_path) ?? null) : null),
    opening_cents: Number(l.opening_cents ?? 0), increment_cents: Number(l.increment_cents ?? 10000),
    current_cents: l.current_cents == null ? null : Number(l.current_cents), bid_count: Number(l.bid_count ?? 0),
    ends_at: l.ends_at ?? null, status: l.status ?? "open", reserve_met: l.reserve_met ?? null,
    has_reserve: l.has_reserve ?? l.reserve_met != null, you_lead: Boolean(l.you_lead),
    you_bid: Boolean(l.you_bid ?? (l.your_max_cents != null || l.you_lead)), your_max_cents: l.your_max_cents == null ? null : Number(l.your_max_cents),
  }));
  return { rows: rows.sort((a, b) => a.lot_no - b.lot_no), state: "ok" };
}

export type BidResult = { current_cents: number; you_lead: boolean; ends_at: string | null; reserve_met: boolean | null; bid_count: number };

export async function placeBid(lotId: string, amountCents: number, maxCents: number | null): Promise<Result<BidResult>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("place_bid", { p_lot: lotId, p_amount_cents: amountCents, p_max_cents: maxCents });
  if (error) {
    const missing = isMissing(error);
    // place_bid raises "HG_CODE: plain words" for its own rules (too low, closed, own lot, too many bids).
    const own = memberMessage(error);
    return { ok: false, missing, needsHold: error.message.startsWith("HG_CARD_HOLD"), error: missing ? "Bidding isn't switched on yet. No bid was placed." : own ?? "The bid didn't go through. Check your signal and try again." };
  }
  const row = (Array.isArray(data) ? data[0] : data) as Partial<BidResult> | null;
  return { ok: true, data: { current_cents: Number(row?.current_cents ?? amountCents), you_lead: Boolean(row?.you_lead), ends_at: row?.ends_at ?? null,
    reserve_met: row?.reserve_met ?? null, bid_count: Number(row?.bid_count ?? 0) } };
}

// Whether my bids in this sale need a card hold first, and whether I have one. Null when the sale asks for none.
export type CardHold = { held: boolean; cents: number };
export async function myCardHold(auctionId: string): Promise<CardHold | null> {
  if (!uuid(auctionId)) return null;
  const sb = await supabaseServer();
  const row = (await loadRows<{ needed: boolean; held: boolean; hold_cents: number }>(sb.rpc("auction_hold_state", { p_auction: auctionId }))).rows[0];
  return row?.needed ? { held: row.held, cents: row.hold_cents } : null;
}

// My active listings (to offer as lots). listings is the market thread's table.
export type MyListing = { id: string; title: string; kind: string; price_cents: number | null; status: string };
export async function myActiveListings(): Promise<Loaded<MyListing>> {
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { rows: [], state: "ok" };
  return loadRows<MyListing>(sb.from("listings").select("id,title,kind,price_cents,status").eq("seller_id", u.user.id).eq("status", "active")
    .order("created_at", { ascending: false }).limit(100));
}

export type NewLot = { listing_id: string; opening_cents: number; increment_cents: number; reserve_cents: number | null };
export type NewAuction = { title: string; description: string | null; terms: string; starts_at: string; ends_at: string; lots: NewLot[] };

// Inserts the auction (status live: it shows as upcoming until it starts) and its lots. Lots close one minute
// apart. Reserves go to the lockbox through auction_lot_set_reserve; if that isn't there yet, the sale still
// publishes and the host is told the reserves weren't kept.
export async function createAuction(a: NewAuction): Promise<Result<{ id: string; reservesKept: boolean }>> {
  const sb = await supabaseServer();
  const ins = await sb.from("auctions").insert({ title: a.title, description: a.description, terms: a.terms, starts_at: a.starts_at, ends_at: a.ends_at, status: "live" }).select("id").limit(1);
  if (ins.error) return failAuction(ins.error);
  const id = (ins.data?.[0] as { id?: string } | undefined)?.id;
  if (!id) return { ok: false, error: "The sale didn't save. Try again." };
  const lots = await sb.from("auction_lots").insert(a.lots.map((l, i) => ({
    auction_id: id, listing_id: l.listing_id, lot_no: i + 1, opening_cents: l.opening_cents, increment_cents: l.increment_cents,
    ends_at: staggeredEnd(a.ends_at, i),
  }))).select("id,listing_id");
  if (lots.error) {
    await sb.from("auctions").update({ status: "cancelled" }).eq("id", id);
    return failAuction(lots.error);
  }
  let reservesKept = true;
  const byListing = new Map(((lots.data ?? []) as { id: string; listing_id: string }[]).map((l) => [l.listing_id, l.id]));
  for (const l of a.lots) {
    if (l.reserve_cents == null) continue;
    const lotId = byListing.get(l.listing_id);
    if (!lotId) { reservesKept = false; continue; }
    const { error } = await sb.rpc("auction_lot_set_reserve", { p_lot: lotId, p_reserve_cents: l.reserve_cents });
    if (error) reservesKept = false;
  }
  return { ok: true, data: { id, reservesKept } };
}

// The backend's own rule messages ("HG_LOT_CLOSED: bidding on this lot has ended") are written for members.
export function memberMessage(e: { code?: string; message?: string } | null): string | null {
  const m = /^HG_[A-Z_]+:\s*(.+)$/.exec(e?.message ?? "");
  if (m) { const t = (m[1] ?? "").trim(); return `${t.charAt(0).toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? "" : "."}`; }
  return e?.code === "P0001" && e.message ? e.message : null;
}

function failAuction(e: { code?: string; message?: string }): Result<never> {
  const missing = isMissing(e);
  const own = memberMessage(e);
  return { ok: false, missing, error: missing ? "Online sales aren't switched on yet. Nothing was lost." : own ?? "The sale didn't save. Check your signal and try again." };
}

// The server's clock for one render (countdowns on the phone start from it).
export function serverNow(): number {
  return Date.now();
}
