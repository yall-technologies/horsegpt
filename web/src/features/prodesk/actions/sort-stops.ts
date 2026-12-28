"use server";
import { send } from "@core/desk/call";
import { isId } from "@core/desk/form";
import { isYmd } from "@/lib/care-dates";
import { answerOf, heldFor } from "../data/answer";
import type { Answer, SortItem } from "../domain/visit-item";

export async function sortStops(item: SortItem, member: string): Promise<Answer> {
  const held = await heldFor(member);
  if (held) return held;
  if (!isId(item.page) || !isYmd(item.day) || !Array.isArray(item.ids) || !item.ids.every(isId)) return { state: "refused", message: "Reload the page and try again." };
  return answerOf(await send("pro_stops_sort", { p_page: item.page, p_day: item.day, p_ids: item.ids }), "Order saved.");
}
