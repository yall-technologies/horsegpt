"use server";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/app/(app)/barn/actions";
import { FEED_KINDS } from "@/lib/barn-shared";
import { isYmd, todayIn } from "@/lib/care-dates";
import { GRADUAL_MAX, GRADUAL_MIN, gradualPlan } from "@/lib/feed-deep";
import { applyGradual, changeFeedItem, stopFeedItem } from "@/lib/data/barn-deep";
import { getTz } from "@core/config/tz";
import { ANY_AMOUNT, numberIn, numberProblem } from "@/lib/read-number";

const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const refresh = () => { for (const p of ["/barn", "/barn/feed", "/today"]) revalidatePath(p); };
const bad = (message: string): ActionResult => ({ ok: false, message });

/** Change one item of a plan (amount, product, soaked). The board shows "NEW: ..." for 3 days. */
export async function changeFeedAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const id = str(f, "id", 40), product = str(f, "product", 120), kind = str(f, "kind", 20), typed = str(f, "amount", 20);
    const why = numberProblem(typed, ANY_AMOUNT), amount = typed ? numberIn(typed, ANY_AMOUNT) : null;
    if (why) return bad(why);
    if (!isUuid(id)) return bad("That feed item is gone. Reload the page.");
    if (!product) return bad("Say what the feed is.");
    if (!(FEED_KINDS as readonly string[]).includes(kind)) return bad("Pick a kind of feed.");
    const r = await changeFeedItem(id, { product, kind, amount, unit: str(f, "unit", 20) || null, soaked: f.get("soaked") === "on" });
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Changed. The board shows it as new for 3 days." };
  } catch { return bad(OFFLINE); }
}
export async function stopFeedAction(id: string): Promise<ActionResult> {
  try {
    if (!isUuid(id)) return bad("That feed item is gone.");
    const r = await stopFeedItem(id);
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: "Taken off from today." };
  } catch { return bad(OFFLINE); }
}
/** A gradual switch: dated feed items for each step. */
export async function gradualAction(_: ActionResult | null, f: FormData): Promise<ActionResult> {
  try {
    const horse = str(f, "horse", 40), oldProduct = str(f, "old", 120), product = str(f, "product", 120), kind = str(f, "kind", 20);
    const days = Number(str(f, "days", 3)), typed = str(f, "amount", 20), amount = typed ? numberIn(typed, ANY_AMOUNT) : null, unit = str(f, "unit", 20) || null;
    const start = str(f, "start", 10) || todayIn(await getTz());
    if (!isUuid(horse)) return bad("Pick a horse.");
    if (!oldProduct) return bad("Pick the feed you are switching away from.");
    if (!product) return bad("Say what the new feed is.");
    if (oldProduct.toLowerCase() === product.toLowerCase()) return bad("The new feed is the same as the old one.");
    if (!(FEED_KINDS as readonly string[]).includes(kind)) return bad("Pick a kind of feed.");
    if (!isYmd(start)) return bad("Pick a start date.");
    if (!Number.isInteger(days) || days < GRADUAL_MIN || days > GRADUAL_MAX) return bad(`Pick ${GRADUAL_MIN} to ${GRADUAL_MAX} days.`);
    if (numberProblem(typed, ANY_AMOUNT)) return bad(numberProblem(typed, ANY_AMOUNT));
    if (amount == null || amount <= 0) return bad("Say how much of the new feed the horse gets once the switch is done.");
    const r = await applyGradual({ animalId: horse, oldProduct, to: { kind, product, amount, unit }, days, start }, (from) =>
      gradualPlan({ days, start, from, to: { kind, product, amount, unit } }));
    if (!r.ok) return bad(r.error);
    refresh();
    return { ok: true, message: `Switch planned: ${r.id} dated feed items. The old feed steps down every other day.` };
  } catch { return bad(OFFLINE); }
}
