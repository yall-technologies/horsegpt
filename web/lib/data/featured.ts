import "server-only";
import { db } from "./db";
import { loadRows, isMissing, type Loaded } from "./safe";

// Featured (paid) listings. Tables (horsegpt, migration 20261216340000): featured_kinds, featured_placements;
// functions featured_listings(kind), featured_active(kind), featured_start(kind, item, days),
// featured_set_session(id, session), featured_confirm(id, session).

export type Listing = { kind: string; item_id: string; title: string; detail: string | null; is_mine: boolean; featured_until: string | null; listed_at: string };
export type Kind = { kind: string; label: string; price_7_cents: number; price_30_cents: number };
export type Placement = { id: string; kind: string; item_id: string; title: string; days: number; amount_cents: number; status: string;
  stripe_session_id: string | null; featured_until: string | null; created_at: string };
export type Saved<T = string> = { ok: true; id: T } | { ok: false; error: string };

export async function listListings(kind?: string | null): Promise<Loaded<Listing>> {
  const { sb } = await db();
  return loadRows<Listing>(sb.rpc("featured_listings", { p_kind: kind ?? null }));
}

export async function listKinds(): Promise<Loaded<Kind>> {
  const { sb } = await db();
  return loadRows<Kind>(sb.from("featured_kinds").select("kind,label,price_7_cents,price_30_cents").eq("active", true).order("kind"));
}

export async function myPlacements(): Promise<Loaded<Placement>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<Placement>(sb.from("featured_placements").select("id,kind,item_id,title,days,amount_cents,status,stripe_session_id,featured_until,created_at")
    .eq("owner_id", userId).order("created_at", { ascending: false }).limit(100));
}

export async function getPlacement(id: string): Promise<Placement | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const r = await myPlacements();
  return r.rows.find((p) => p.id === id) ?? null;
}

function err(e: { code?: string; message?: string } | null, where: string): { ok: false; error: string } {
  console.error(`[featured] ${where}:`, e?.message ?? e);
  if (isMissing(e)) return { ok: false, error: "Featured listings aren't switched on yet." };
  if (/not yours|not for sale/.test(e?.message ?? "")) return { ok: false, error: "That listing isn't yours, or it isn't marked for sale any more." };
  if (/too many/.test(e?.message ?? "")) return { ok: false, error: "Too many unfinished payments today. Try again tomorrow." };
  return { ok: false, error: "That didn't go through. Check your signal and try again." };
}

export async function startPlacement(kind: string, itemId: string, days: 7 | 30): Promise<Saved<{ id: string; title: string; amount_cents: number; days: number }>> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("featured_start", { p_kind: kind, p_item: itemId, p_days: days });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return err(error, "start");
  return { ok: true, id: row as { id: string; title: string; amount_cents: number; days: number } };
}

export async function setSession(id: string, session: string): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.rpc("featured_set_session", { p_id: id, p_session: session });
  if (error) return err(error, "setSession");
  return { ok: true, id };
}

export async function confirmPlacement(id: string, session: string): Promise<Saved> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("featured_confirm", { p_id: id, p_session: session });
  if (error) return err(error, "confirm");
  return { ok: true, id: String(data ?? "") };
}

export type OwnHorse = { id: string; name: string; barn_name: string | null; sale_status: string | null };

/** The member's own horses with their sale status, so one can be listed for sale here. */
export async function myHorses(): Promise<Loaded<OwnHorse>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<OwnHorse>(sb.from("animals").select("id,name,barn_name,sale_status").eq("owner_id", userId).is("hidden_at", null).order("name").limit(1000));
}

export async function setHorseSale(id: string, status: "for_sale" | "for_lease" | "not_for_sale"): Promise<Saved> {
  const { sb, userId } = await db();
  const { data, error } = await sb.from("animals").update({ sale_status: status }).eq("id", id).eq("owner_id", userId ?? "").select("id");
  if (error) return err(error, "setHorseSale");
  if (!data?.length) return { ok: false, error: "That horse isn't on your list." };
  return { ok: true, id };
}
