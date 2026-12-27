import "server-only";
import { db } from "@core/data/db";
import { signPaths } from "@/lib/data/market";
import type { FoundProduct, Product, Shop, ShopCode, ShopNumbers, ShopOrder } from "../domain/shop-types";
import { readRows } from "./call";

export const FIND_PAGE = 24;
const LIST_MAX = 500;
const SHOPS_SHOWN = 12;

export async function findProducts(f: { q: string; category: string; ships: boolean; shop?: string; page: number }) {
  const r = await readRows<FoundProduct>("shop_find", { p: { q: f.q, category: f.category, shop: f.shop ?? "", ships: String(f.ships), limit: FIND_PAGE, offset: (f.page - 1) * FIND_PAGE } });
  const urls = await signPaths(r.rows.map((p) => p.photo_path ?? ""));
  return { rows: r.rows.map((p) => ({ ...p, photo_url: urls.get(p.photo_path ?? "") ?? null })), failed: r.failed, more: f.page * FIND_PAGE < Number(r.rows[0]?.total ?? 0) };
}

export async function findShops(q: string) {
  const { sb, userId } = await db();
  if (!userId || !q) return [];
  const { data } = await sb.from("shops").select("id, name, about").eq("open", true).ilike("name", `%${q.replace(/[\\%_]/g, "\\$&")}%`).order("name").limit(SHOPS_SHOWN);
  return (data ?? []) as Pick<Shop, "id" | "name" | "about">[];
}

export async function categories(): Promise<string[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("shop_products").select("category").eq("status", "live").not("category", "is", null).limit(LIST_MAX);
  return [...new Set((data ?? []).map((r) => String(r.category)))].sort((a, b) => a.localeCompare(b));
}

export async function getShop(id: string): Promise<{ shop: Shop | null; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { shop: null, failed: false };
  const { data, error } = await sb.from("shops").select("*").eq("id", id).maybeSingle();
  return { shop: (data as Shop | null) ?? null, failed: Boolean(error) };
}

/** True when Stripe has cleared the shop's owner and card payments are switched on. A failed read means no card. */
export async function shopTakesCards(id: string): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId) return false;
  return (await sb.rpc("shop_takes_cards", { p_shop: id })).data === true;
}

/** The member's own shop, or one of a business page they help run. */
export async function myShop(): Promise<{ shop: Shop | null; failed: boolean; userId: string | null }> {
  const { sb, userId } = await db();
  if (!userId) return { shop: null, failed: false, userId };
  const own = await sb.from("shops").select("*").eq("owner_id", userId).maybeSingle();
  if (own.error || own.data) return { shop: (own.data as Shop | null) ?? null, failed: Boolean(own.error), userId };
  const teams = await sb.from("org_members").select("profile_id").eq("user_id", userId).eq("status", "active").eq("role", "admin");
  const pages = (teams.data ?? []).map((r) => String(r.profile_id));
  if (!pages.length) return { shop: null, failed: false, userId };
  const theirs = await sb.from("shops").select("*").in("profile_id", pages).limit(1);
  return { shop: (theirs.data?.[0] as Shop | undefined) ?? null, failed: Boolean(theirs.error), userId };
}

export async function myBusinessPages() {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("profiles").select("id, name").eq("owner_id", userId).in("kind", ["farm", "business", "trainer"]).limit(LIST_MAX);
  return (data ?? []) as { id: string; name: string }[];
}

const kept = (p: Product): Product => ({ ...p, shop_variants: p.shop_variants.filter((v) => !v.gone).sort((a, b) => a.place - b.place) });

/** A shop's products with their sizes. The public side asks for live ones only; the owner sees drafts too. */
export async function shopProducts(shop: string, all = false) {
  const { sb, userId } = await db();
  if (!userId) return { rows: [] as (Product & { photo_url: string | null })[], failed: false };
  let q = sb.from("shop_products").select("*, shop_variants(*)").eq("shop_id", shop);
  q = all ? q.neq("status", "gone") : q.eq("status", "live");
  const { data, error } = await q.order("created_at", { ascending: false }).limit(LIST_MAX);
  const rows = ((data ?? []) as Product[]).map(kept);
  const urls = await signPaths(rows.map((p) => p.photos[0]?.path ?? ""));
  return { rows: rows.map((p) => ({ ...p, photo_url: urls.get(p.photos[0]?.path ?? "") ?? null })), failed: Boolean(error) };
}

export async function getProduct(id: string) {
  const { sb, userId } = await db();
  if (!userId) return { product: null, photos: [] as string[], failed: false };
  const { data, error } = await sb.from("shop_products").select("*, shop_variants(*)").eq("id", id).maybeSingle();
  if (!data) return { product: null, photos: [] as string[], failed: Boolean(error) };
  const product = kept(data as Product);
  const urls = await signPaths(product.photos.map((p) => p.path));
  return { product, photos: product.photos.map((p) => urls.get(p.path) ?? "").filter(Boolean), failed: false };
}

export async function signedPhotos(paths: string[]) {
  const urls = await signPaths(paths);
  return paths.map((path) => ({ path, url: urls.get(path) ?? null }));
}

/** The member's own orders (no shop), or the orders a shop has to look after. */
export const shopOrders = (shop: string | null) => readRows<ShopOrder>("shop_orders_list", { p_shop: shop });
export const shopNumbers = (shop: string, days: number) => readRows<ShopNumbers>("shop_numbers", { p_shop: shop, p_days: days });

export async function shopCodes(shop: string): Promise<ShopCode[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data } = await sb.from("shop_codes").select("*").eq("shop_id", shop).order("created_at", { ascending: false }).limit(LIST_MAX);
  return (data ?? []) as ShopCode[];
}

export async function reminderDays(product: string): Promise<number | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("shop_reorders").select("every_days").eq("product_id", product).eq("user_id", userId).maybeSingle();
  return (data?.every_days as number | undefined) ?? null;
}

/** Whether this member is under 18, so the basket can say a parent has to say yes. */
export async function iAmUnder18(): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId) return false;
  const { data } = await sb.rpc("is_minor_account", { p_user: userId });
  return data === true;
}
