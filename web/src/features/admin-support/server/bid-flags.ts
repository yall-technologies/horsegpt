import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

type Flag = { id: string; auction_id: string; lot_id: string; bidder_id: string; seller_id: string; ties: string[]; created_at: string };
type Card = { display_name: string; member_no: number };
export type FlaggedPerson = { name: string; no: number | null };
export type FlaggedBid = { id: string; auctionId: string; sale: string; lotNo: number | null; priceCents: number | null; bidder: FlaggedPerson; seller: FlaggedPerson; ties: string[]; at: string };

/** Bids from someone tied to the seller that staff haven't looked at yet, oldest first. Admins only, by the database. */
export async function listBidFlags(): Promise<Loaded<FlaggedBid>> {
  const sb = await supabaseServer();
  const flags = await loadRows<Flag>(sb.from("auction_bid_flags").select("id, auction_id, lot_id, bidder_id, seller_id, ties, created_at").eq("review", "waiting").order("created_at"));
  if (!flags.rows.length) return { ...flags, rows: [] };
  const people = [...new Set(flags.rows.flatMap((f) => [f.bidder_id, f.seller_id]))];
  const [sales, lots, cards] = await Promise.all([
    loadRows<{ id: string; title: string }>(sb.from("auctions").select("id, title").in("id", flags.rows.map((f) => f.auction_id))),
    loadRows<{ id: string; lot_no: number; current_cents: number | null }>(sb.from("auction_lots").select("id, lot_no, current_cents").in("id", flags.rows.map((f) => f.lot_id))),
    Promise.all(people.map(async (id) => [id, (await loadRows<Card>(sb.rpc("member_card", { p_user: id }))).rows[0]] as const)),
  ]);
  const card = new Map(cards);
  const person = (id: string): FlaggedPerson => ({ name: card.get(id)?.display_name ?? "A member", no: card.get(id)?.member_no ?? null });
  return { ...flags, rows: flags.rows.map((f) => {
    const lot = lots.rows.find((l) => l.id === f.lot_id);
    return {
      id: f.id, auctionId: f.auction_id, sale: sales.rows.find((s) => s.id === f.auction_id)?.title ?? "A sale", lotNo: lot?.lot_no ?? null,
      priceCents: lot?.current_cents ?? null, bidder: person(f.bidder_id), seller: person(f.seller_id), ties: f.ties, at: f.created_at,
    };
  }) };
}
