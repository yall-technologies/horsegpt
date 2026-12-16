import "server-only";
import { db } from "./db";
import { isMissing, loadRows, type Loaded } from "./safe";
import { bidErrorWords, phase } from "@/lib/auction";

// Online auctions. Server only. Tables and functions (schema horsegpt), from
// supabase/migrations/20261216330000_horsegpt_events_extra.sql: event_auction_lots, event_auction_bids, auction_place_bid,
// auction_close, auction_contact, auction_bid_history; photos in the private "event-media" bucket.
// No payment is taken in HorseGPT: winner and seller settle up themselves.

export type Lot = {
  id: string; seller_id: string; kind: "horse" | "item"; title: string; description: string | null; animal_id: string | null; event_id: string | null;
  photo_paths: string[]; location: string | null; starting_cents: number; increment_cents: number; reserve_cents: number | null;
  starts_at: string; ends_at: string; original_ends_at: string; soft_close_minutes: number; extend_minutes: number;
  status: "active" | "cancelled" | "closed"; high_bid_cents: number | null; high_bidder_id: string | null; bid_count: number;
  result: "sold" | "no_sale" | "no_bids" | null; winner_id: string | null; closed_at: string | null; created_at: string;
};
const COLS = "id,seller_id,kind,title,description,animal_id,event_id,photo_paths,location,starting_cents,increment_cents,reserve_cents,starts_at,ends_at,original_ends_at,soft_close_minutes,extend_minutes,status,high_bid_cents,high_bidder_id,bid_count,result,winner_id,closed_at,created_at";

export type Saved<T = string> = { ok: true; id: T } | { ok: false; error: string };
export type BidRow = { amount_cents: number; created_at: string; bidder_label: string; is_me: boolean };
export type Contact = { role: "winner" | "seller"; handle: string; name: string };

const num = (l: Lot): Lot => ({
  ...l, starting_cents: Number(l.starting_cents), increment_cents: Number(l.increment_cents), reserve_cents: l.reserve_cents == null ? null : Number(l.reserve_cents),
  high_bid_cents: l.high_bid_cents == null ? null : Number(l.high_bid_cents), bid_count: Number(l.bid_count), photo_paths: l.photo_paths ?? [],
});

export type LotFilter = "open" | "ended" | "mine" | "bids";

export async function listLots(filter: LotFilter): Promise<Loaded<Lot> & { me: string | null }> {
  const { sb, userId } = await db();
  const now = new Date().toISOString();
  let q = sb.from("event_auction_lots").select(COLS);
  if (filter === "open") q = q.eq("status", "active").gt("ends_at", now).order("ends_at", { ascending: true });
  else if (filter === "ended") q = q.neq("status", "cancelled").lte("ends_at", now).order("ends_at", { ascending: false });
  else if (filter === "mine") q = q.eq("seller_id", userId ?? "").order("created_at", { ascending: false });
  else {
    const b = await loadRows<{ lot_id: string }>(sb.from("event_auction_bids").select("lot_id").eq("bidder_id", userId ?? "").order("created_at", { ascending: false }).limit(500));
    if (b.state !== "ok") return { rows: [], state: b.state, me: userId };
    const ids = [...new Set(b.rows.map((x) => x.lot_id))];
    if (!ids.length) return { rows: [], state: "ok", me: userId };
    q = q.in("id", ids).order("ends_at", { ascending: false });
  }
  const r = await loadRows<Lot>(q.limit(100));
  return { ...r, rows: r.rows.map(num), me: userId };
}

export async function getLot(id: string): Promise<{ lot: Lot | null; state: Loaded<Lot>["state"]; me: string | null }> {
  const { sb, userId } = await db();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { lot: null, state: "ok", me: userId };
  let r = await loadRows<Lot>(sb.from("event_auction_lots").select(COLS).eq("id", id).maybeSingle());
  const lot = r.rows[0];
  // Bidding time is up but no one closed it yet (pg_cron does it each minute): close it now.
  if (lot && lot.status === "active" && Date.parse(lot.ends_at) <= Date.now()) {
    await sb.rpc("auction_close", { p_lot: id });
    // The limit makes this a different request from the first read: Next.js reuses an identical GET within one page
    // render, which would hand back the lot as it was before it closed.
    r = await loadRows<Lot>(sb.from("event_auction_lots").select(COLS).eq("id", id).limit(1).maybeSingle());
  }
  return { lot: r.rows[0] ? num(r.rows[0]) : null, state: r.state, me: userId };
}

export async function bidHistory(id: string): Promise<Loaded<BidRow>> {
  const { sb } = await db();
  const r = await loadRows<BidRow>(sb.rpc("auction_bid_history", { p_lot: id }));
  return { ...r, rows: r.rows.map((b) => ({ ...b, amount_cents: Number(b.amount_cents) })) };
}

export async function lotContact(id: string): Promise<Contact | null> {
  const { sb } = await db();
  const r = await loadRows<Contact>(sb.rpc("auction_contact", { p_lot: id }));
  const c = r.rows[0];
  if (!c) return null;
  const { member_no: _n, ...rest } = c as Contact & { member_no?: unknown };
  return rest;
}

export async function placeBid(id: string, cents: number): Promise<{ ok: true; highBidCents: number; endsAt: string; extended: boolean; bidCount: number } | { ok: false; error: string }> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("auction_place_bid", { p_lot: id, p_amount_cents: cents });
  if (error) {
    if (isMissing(error)) return { ok: false, error: "Bidding isn't switched on yet." };
    if (!/HG_/.test(error.message ?? "")) console.error("[auctions] bid:", error.message);
    return { ok: false, error: bidErrorWords(error.message) };
  }
  const row = (Array.isArray(data) ? data[0] : data) as { high_bid_cents: number; ends_at: string; extended: boolean; bid_count: number };
  return { ok: true, highBidCents: Number(row.high_bid_cents), endsAt: row.ends_at, extended: Boolean(row.extended), bidCount: Number(row.bid_count) };
}

export async function photoUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { sb } = await db();
  const { data } = await sb.storage.from("event-media").createSignedUrls(paths, 3600).catch(() => ({ data: null }));
  return (data ?? []).map((d) => d.signedUrl).filter((u): u is string => Boolean(u));
}

export type LotInput = {
  kind: "horse" | "item"; title: string; description: string | null; location: string | null; startingCents: number; incrementCents: number;
  reserveCents: number | null; startsAt: string; endsAt: string; softCloseMinutes: number; photoPaths: string[]; animalId: string | null;
};

const lotWords = (m: string) =>
  /HG_AUCTION_BAD_TIMES/.test(m) ? "Run bidding for 1 hour to 30 days, ending in the future."
    : /HG_AUCTION_HAS_BIDS/.test(m) ? "Someone has bid, so only the description, photos and place can change now."
      : /HG_AUCTION_CLOSED/.test(m) ? "This lot is closed."
        : /HG_RATE_LIMIT/.test(m) ? "That's 10 lots today. Try again tomorrow."
          : /HG_AUCTION_BAD_PHOTO/.test(m) ? "A photo didn't upload right. Remove it and add it again."
            : /reserve/.test(m) ? "Reserve can't be below the starting bid."
              : "That didn't save. Check your signal and try again.";

export async function createLot(i: LotInput): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.from("event_auction_lots").insert({
    kind: i.kind, title: i.title, description: i.description, location: i.location, starting_cents: i.startingCents, increment_cents: i.incrementCents,
    reserve_cents: i.reserveCents, starts_at: i.startsAt, ends_at: i.endsAt, soft_close_minutes: i.softCloseMinutes, extend_minutes: Math.max(1, i.softCloseMinutes || 2),
    photo_paths: i.photoPaths, animal_id: i.animalId,
  }).select("id").single();
  if (error) {
    if (isMissing(error)) return { ok: false, error: "Auctions aren't switched on yet. Nothing was lost: try again later." };
    if (!/HG_/.test(error.message ?? "")) console.error("[auctions] create:", error.message);
    return { ok: false, error: lotWords(error.message ?? "") };
  }
  return { ok: true, id: (data as { id: string }).id };
}

export async function updateLotText(id: string, description: string | null, location: string | null): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("event_auction_lots").update({ description, location }).eq("id", id).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "You can't change this lot." };
  return error ? { ok: false, error: lotWords(error.message ?? "") } : { ok: true, id };
}

export async function cancelLot(id: string): Promise<Saved> {
  const { sb } = await db();
  const { error, data } = await sb.from("event_auction_lots").update({ status: "cancelled" }).eq("id", id).select("id");
  if (!error && !(data ?? []).length) return { ok: false, error: "You can't change this lot." };
  return error ? { ok: false, error: lotWords(error.message ?? "") } : { ok: true, id };
}

export async function myHorses(): Promise<{ id: string; name: string }[]> {
  const { sb, userId } = await db();
  const r = await loadRows<{ id: string; name: string; barn_name: string | null }>(sb.from("animals").select("id,name,barn_name").eq("owner_id", userId ?? "").order("name").limit(200));
  return r.rows.map((h) => ({ id: h.id, name: h.barn_name ? `${h.barn_name} (${h.name})` : h.name }));
}

export const lotPhase = (l: Pick<Lot, "status" | "starts_at" | "ends_at">, now: Date) => phase({ status: l.status, startsAt: l.starts_at, endsAt: l.ends_at }, now);
