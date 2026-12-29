"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { id, LOST, say, text, type FormResult } from "../domain/form";

const ASKS: Record<string, [fn: string, arg: string]> = {
  ad: ["listing_parent_answer", "p_listing"],
  offer: ["market_offer_parent", "p_offer"],
  accept: ["market_offer_parent", "p_offer"],
  order: ["shop_order_parent", "p_order"],
};

export async function answerAsParent(_: FormResult, f: FormData): Promise<FormResult> {
  const item = id(f, "item");
  const ask = ASKS[text(f, "what")];
  const yes = text(f, "answer");
  if (!item || !ask || (yes !== "yes" && yes !== "no")) return say(false, LOST);
  const r = await change(ask[0], { [ask[1]]: item, p_yes: yes === "yes", ...(ask[0] === "listing_parent_answer" ? { p_seen: text(f, "seen") } : {}) });
  // The child changed the ad meanwhile: the page shows the new one, and the parent answers again.
  if (!r.ok) revalidatePath("/market/parent");
  if (!r.ok) return say(false, r.error);
  revalidatePath("/market/parent");
  redirect(`/market/parent?done=${yes}`);
}
