"use server";
import { db } from "@core/data/db";
import { cleanBasket, type BasketLine } from "../domain/basket-rules";
import { isUuid, TEXT } from "../domain/form";
import { marketProblem } from "../domain/problems";

export type QuoteLine = { variant: string; qty: number; title: string; label: string; price_cents: number; stock: number | null; gone: boolean };
export type Quote = {
  lines: QuoteLine[]; totals: { items_cents: number; off_cents: number; ship_cents: number; tax_cents: number; total_cents: number; exempt_reason: string | null } | null; problem: string | null;
};
type Row = { id: string; label: string; price_cents: number; stock: number | null; gone: boolean; shop_products: { title: string; shop_id: string; status: string } | null };

/** What the basket costs today. Names, prices and totals all come from the shop, never from the device. */
export async function priceBasket(shop: string, basket: BasketLine[], code: string, ship: boolean, zone: string | null): Promise<Quote> {
  const lines = cleanBasket(basket);
  const { sb, userId } = await db();
  if (!userId || !isUuid(shop) || !lines.length) return { lines: [], totals: null, problem: userId ? null : "Sign in again to save." };
  const read = await sb.from("shop_variants").select("id, label, price_cents, stock, gone, shop_products(title, shop_id, status)").in("id", lines.map((l) => l.variant));
  if (read.error) return { lines: [], totals: null, problem: "Your basket didn't load. Check your signal and try again." };
  const found = new Map(((read.data ?? []) as unknown as Row[]).map((r) => [r.id, r]));
  const shown = lines.map((l) => {
    const v = found.get(l.variant);
    const p = v?.shop_products;
    return { variant: l.variant, qty: l.qty, title: p?.title ?? "No longer sold", label: v?.label ?? "", price_cents: v?.price_cents ?? 0, stock: v?.stock ?? null, gone: !v || v.gone || p?.shop_id !== shop || p.status !== "live" };
  });
  const { data, error } = await sb.rpc("store_quote", { p_shop: shop, p_lines: lines, p: { code: code.slice(0, TEXT.short), ship, zone: isUuid(zone) ? zone : null } });
  if (error) return { lines: shown, totals: null, problem: marketProblem(error.message) ?? "The total couldn't be worked out. Try again." };
  return { lines: shown, totals: (data as Quote["totals"][])[0] ?? null, problem: null };
}
