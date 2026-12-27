import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { getTz } from "@core/config/tz";
import { dayWords, firstDay, nextDays } from "@core/forms/days";
import { liveText } from "@core/policy/live";
import { choices, dollars } from "@core/forms/show";
import { readLiveFlag } from "@core/policy/live-flag";
import { todayIn } from "@/lib/care-dates";
import type { BasketStore } from "../domain/basket-store-parts";

const DELIVER_AHEAD = 28;
type ZoneRow = { id: string; name: string; fee_cents: number; min_cents: number; days: number[] };
type Owed = { account_id: string; owed_cents: number; limit_cents: number | null; closed: boolean };

/** Whether this shop runs a store counter, and the counter is switched on. */
export const hasCounter = cache(async (shop: string): Promise<boolean> => {
  const { sb, userId } = await db();
  if (!userId || !(await readLiveFlag("app_countertop"))) return false;
  return Boolean((await sb.from("store_setup").select("id").eq("shop_id", shop).maybeSingle()).data);
});

/** What a store adds to the basket: the areas it drives to, and the buyer's house account. Null for any other shop. */
export async function basketStore(shop: string): Promise<BasketStore | null> {
  if (!(await hasCounter(shop))) return null;
  const { sb } = await db();
  const [deliver, charge, tz] = await Promise.all([readLiveFlag("store_deliveries"), readLiveFlag("store_house_accounts"), getTz()]);
  const [zones, owed] = await Promise.all([
    deliver ? sb.from("store_zones").select("id, name, fee_cents, min_cents, days").eq("shop_id", shop).eq("gone", false).order("name") : null,
    charge ? sb.rpc("store_my_owed", { p_shop: shop }) : null,
  ]);
  const today = firstDay(todayIn(tz), new Date()), mine = ((owed?.data ?? []) as Owed[]).find((a) => !a.closed);
  return {
    areas: ((zones?.data ?? []) as ZoneRow[]).map((z) => ({
      id: z.id, name: z.name, fee: z.fee_cents ? dollars(z.fee_cents) : "free", least: z.min_cents > 0 ? dollars(z.min_cents) : null,
      days: nextDays(z.days, today, DELIVER_AHEAD).map((day) => ({ day, words: dayWords(day) })),
    })),
    account: mine ? { owed_cents: Number(mine.owed_cents), limit_cents: mine.limit_cents === null ? null : Number(mine.limit_cents) } : null,
    failed: Boolean(zones?.error ?? owed?.error),
  };
}
/** The usual kinds of product, a list an admin keeps, for the category box. */
export const productKinds = async (): Promise<string[]> => choices(await liveText("store_product_kinds"));
