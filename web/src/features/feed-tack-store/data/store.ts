import "server-only";
import { cache } from "react";
import { batches } from "@core/data/batches";
import { db, loaded, type Loaded } from "@core/data/db";
import { myShop, shopProducts, type Shop } from "@features/marketplace/server";
import { LIST_MAX } from "../config/limits";
import type { Account, AccountRow, Item, Numbers, Place, PlaceStock, Setup, Size, Special, Stop, ToDeliver, Zone } from "../domain/types";
import { readRows } from "./call";

export type Store = { shop: Shop; setup: Setup | null };

/** The store this person runs, with its own setup. setup is null until they save it once. */
export const myStore = cache(async (): Promise<{ store: Store | null; failed: boolean; userId: string | null }> => {
  const { shop, failed, userId } = await myShop();
  if (!shop) return { store: null, failed, userId };
  const { sb } = await db();
  const r = await sb.from("store_setup").select("*").eq("shop_id", shop.id).maybeSingle();
  return { store: { shop, setup: (r.data as Setup | null) ?? null }, failed: Boolean(r.error), userId };
});

async function rowsOf<T>(table: string, column: string, value: string | string[]): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  if (!userId || !value.length) return { rows: [], failed: false };
  const read = () => sb.from(table).select("*").limit(LIST_MAX);
  const parts = await Promise.all(Array.isArray(value) ? batches(value).map((some) => read().in(column, some)) : [read().eq(column, value)]);
  return loaded(parts.flatMap((p) => (p.data ?? []) as T[]), parts.find((p) => p.error)?.error ?? null, table);
}
const byName = <T extends { name: string }>(r: Loaded<T>): Loaded<T> => ({ ...r, rows: [...r.rows].sort((a, b) => a.name.localeCompare(b.name)) });

export const places = async (shop: string) => { const r = byName(await rowsOf<Place>("store_places", "shop_id", shop)); return { ...r, rows: r.rows.filter((p) => !p.gone) }; };
export const zones = async (shop: string) => { const r = byName(await rowsOf<Zone>("store_zones", "shop_id", shop)); return { ...r, rows: r.rows.filter((z) => !z.gone) }; };
export const items = (products: string[]) => rowsOf<Item>("store_items", "product_id", products);
export const placeStock = (at: string[]) => rowsOf<PlaceStock>("store_place_stock", "place_id", at);
export const accountRows = (shop: string) => readRows<AccountRow>("store_accounts_list", { p_shop: shop });
export const accountFacts = async (shop: string) => byName(await rowsOf<Account>("store_accounts", "shop_id", shop));
export const specials = async (shop: string) => {
  const r = await rowsOf<Special>("store_specials", "shop_id", shop);
  return { ...r, rows: [...r.rows].sort((a, b) => b.created_at.localeCompare(a.created_at)) };
};
export const toDeliver = (shop: string) => readRows<ToDeliver>("store_to_deliver", { p_shop: shop });
export const stopsOn = (shop: string, day: string) => readRows<Stop>("store_day", { p_shop: shop, p_day: day });

/** Everything on sale at a shop, one row a size. */
export async function sizes(shop: string): Promise<Loaded<Size>> {
  const r = await shopProducts(shop);
  return { failed: r.failed, rows: r.rows.flatMap((p) => p.shop_variants.map((v) => ({ variant: v.id, product: p.id, title: v.label ? `${p.title} (${v.label})` : p.title, price_cents: v.price_cents, stock: v.stock }))) };
}

/** What came in between two days, both counted. */
export const numbers = async (shop: string, from: string, to: string) => {
  const r = await readRows<Numbers>("store_numbers", { p_shop: shop, p_from: from, p_to: to });
  return { row: r.rows[0] ?? null, failed: r.failed };
};
