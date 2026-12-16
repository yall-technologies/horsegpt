"use server";
import { revalidatePath } from "next/cache";
import { TIMES } from "@/lib/barn-shared";
import { addFeedItem, ensurePlan } from "@/lib/data/barn";
import { getHorse } from "@/lib/data/care";
import { planFromFeeds, type Feed } from "@/lib/nutrients";

export type ActionResult = { ok: boolean; message: string };
const bad = (message: string): ActionResult => ({ ok: false, message });
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const fin = (n: unknown, lo: number, hi: number) => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi;

/** Save the feeds you entered (with their nutrient numbers) as a horse's feed plan, split over the chosen feedings. */
export async function feedsToPlanAction(horse: string, feeds: Feed[], times: string[]): Promise<ActionResult> {
  try {
    if (!isUuid(horse) || !(await getHorse(horse))) return bad("Pick a horse.");
    const picked = times.filter((t) => (TIMES as readonly string[]).includes(t));
    if (!picked.length) return bad("Pick at least one feeding time.");
    const ok = Array.isArray(feeds) ? feeds.slice(0, 12).filter((f) => f && typeof f.name === "string" && ["hay", "grain", "supplement", "other"].includes(f.kind)
      && fin(f.lbPerDay, 0, 200) && fin(f.dmPct, 1, 100) && fin(f.deMcalLb, 0, 5) && fin(f.cpPct, 0, 100) && fin(f.caPct, 0, 50) && fin(f.pPct, 0, 50)
      && (f.nscPct == null || fin(f.nscPct, 0, 100))) : [];
    const items = planFromFeeds(ok, picked.length);
    if (!items.length) return bad("Add at least one feed with an amount.");
    for (const time of picked) {
      const p = await ensurePlan(horse, time);
      if (!p.ok) return bad(p.error);
      for (const it of items) {
        const a = await addFeedItem(p.id, { kind: it.kind, product: it.product, amount: it.amount, unit: it.unit, soaked: false, nutrients: it.nutrients });
        if (!a.ok) return bad(a.error);
      }
    }
    for (const path of ["/barn", "/barn/feed", "/tools/ration"]) revalidatePath(path);
    return { ok: true, message: `Saved to the feed plan: ${items.length} ${items.length === 1 ? "item" : "items"} in ${picked.length} ${picked.length === 1 ? "feeding" : "feedings"}, with their nutrient numbers.` };
  } catch { return bad("No signal, or the server didn't answer. Nothing was saved: try again."); }
}
