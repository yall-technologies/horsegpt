import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { readLiveFlag } from "@core/policy/live-flag";
import { LIST } from "../config/limits";
import { persistVerifiedFind } from "../domain/public-api";
import { COLS, type Circle, type Find, type Key, type KeyAsk } from "./rows";

/** The circles the member is in, checked finds, and their own partner keys. An admin's extra rights don't add other people's circles here. */
export async function loadHome() {
  const { sb, userId } = await db();
  if (!userId) return null;
  const mine = await loadRows<{ circle_id: string }>(sb.from("open_ag_circle_people").select("circle_id").eq("owner_id", userId).limit(LIST.circles));
  const [circles, finds, asks, keys, partners] = await Promise.all([
    loadRows<Circle>(sb.from("open_ag_circles").select(COLS.circle).in("id", mine.rows.map((m) => m.circle_id)).order("circle_name").limit(LIST.circles)),
    loadRows<Find>(sb.from("open_ag_web_finds").select(COLS.find).eq("verified", true).order("created_at", { ascending: false }).limit(LIST.finds)),
    loadRows<KeyAsk>(sb.from("open_ag_key_asks").select(COLS.ask).eq("owner_id", userId).order("created_at", { ascending: false }).limit(LIST.asks)),
    loadRows<Key>(sb.from("public_api_keys").select(COLS.key).eq("owner_user_id", userId).order("created_at", { ascending: false }).limit(LIST.keys)),
    readLiveFlag("partner_api_on"),
  ]);
  return {
    open: circles.rows.filter((c) => c.status === "active"), closed: circles.rows.filter((c) => c.status !== "active"), finds: finds.rows.filter((f) => persistVerifiedFind(f.verified, f.source_url)),
    asks: asks.rows, keys: keys.rows, partners, failed: [mine, circles, finds, asks, keys].some((r) => r.state === "error"),
  };
}
export type AgHome = NonNullable<Awaited<ReturnType<typeof loadHome>>>;
