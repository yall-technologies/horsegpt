import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import { getShop, type Shop } from "@features/marketplace/server";
import { LIST_MAX } from "../config/limits";
import type { BarnLink } from "../domain/low-stock";
import type { Entry, MyAccount, MySpecial, OrderExtra, Quote, Repeat, Statement, StoreMember } from "../domain/types";
import { readRows, wordsFor } from "./call";

/** The store this member picked. store is null when they have none, or when it closed. */
export async function pickedStore(): Promise<{ store: Shop | null; shown: boolean; failed: boolean; userId: string | null }> {
  const { sb, userId } = await db();
  if (!userId) return { store: null, shown: true, failed: false, userId };
  const { data, error } = await sb.from("store_members").select("shop_id, shown").eq("user_id", userId).maybeSingle();
  const row = data as { shop_id: string; shown: boolean } | null;
  if (!row) return { store: null, shown: true, failed: Boolean(error), userId };
  const { shop, failed } = await getShop(row.shop_id);
  return { store: shop, shown: row.shown, failed, userId };
}
export type FoundStore = { id: string; name: string; about: string | null };
/** Shops that use CounterTop, found by name. */
export async function findStores(q: string): Promise<Loaded<FoundStore>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("store_setup").select("shops!inner(id, name, about, open)").eq("shops.open", true).ilike("shops.name", `%${q.replace(/[\\%_]/g, "\\$&")}%`).limit(LIST_MAX);
  const rows = ((data ?? []) as unknown as { shops: FoundStore }[]).map((r) => r.shops).sort((a, b) => a.name.localeCompare(b.name));
  return loaded(rows, error, "store_setup");
}
export const isStore = async (shop: string): Promise<boolean> => {
  const { sb, userId } = await db();
  return Boolean(userId && (await sb.from("store_setup").select("id").eq("shop_id", shop).maybeSingle()).data);
};
export const members = (shop: string) => readRows<StoreMember>("store_members_list", { p_shop: shop });
export const myAccount = async (shop: string) => { const r = await readRows<MyAccount>("store_my_owed", { p_shop: shop }); return { account: r.rows[0] ?? null, failed: r.failed }; };
export const mySpecials = (shop: string) => readRows<MySpecial>("store_my_specials", { p_shop: shop });
export const statements = (account: string) => readRows<Statement>("store_statements", { p_account: account });
export const entries = (account: string) => readRows<Entry>("store_account_lines", { p_account: account });

export async function repeats(shop: string): Promise<Loaded<Repeat>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("store_repeats").select("*").eq("user_id", userId).eq("shop_id", shop).order("next_on");
  return loaded((data ?? []) as Repeat[], error, "store_repeats");
}
export async function barnLinks(): Promise<Loaded<BarnLink>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("store_barn_links").select("item_id, variant_id, qty").eq("user_id", userId).limit(LIST_MAX);
  return loaded((data ?? []) as BarnLink[], error, "store_barn_links");
}
export async function orderExtras(ids: string[]): Promise<Map<string, OrderExtra>> {
  const { sb, userId } = await db();
  if (!userId || !ids.length) return new Map();
  const { data } = await sb.from("shop_orders").select("id, account_id, zone_id, deliver_on, deposit_cents, exempt_reason").in("id", ids);
  return new Map(((data ?? []) as OrderExtra[]).map((o) => [o.id, o]));
}
/** Today's price for some lines, worked out by the store. */
export async function quote(shop: string, lines: { variant: string; qty: number }[], zone: string | null): Promise<{ quote: Quote | null; problem: string | null }> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("store_quote", { p_shop: shop, p_lines: lines, p: { zone } });
  if (error) return { quote: null, problem: wordsFor(error.message) ?? "The price couldn't be worked out. Try again." };
  return { quote: (data as Quote[])[0] ?? null, problem: null };
}
/** What each repeat order costs today, or why it can't be bought right now. */
export async function repeatPrices(list: Repeat[]): Promise<Map<string, { cents: number | null; problem: string | null }>> {
  const { sb } = await db();
  const found = await Promise.all(list.map(async (r) => {
    const { data, error } = await sb.rpc("store_repeat_price", { p_repeat: r.id });
    return [r.id, error ? { cents: null, problem: wordsFor(error.message) ?? "The price couldn't be worked out. Try again." } : { cents: Number(data), problem: null }] as const;
  }));
  return new Map(found);
}
