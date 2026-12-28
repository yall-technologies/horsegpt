"use server";
import { send } from "@core/desk/call";
import { isId } from "@core/desk/form";
import { answerOf, heldFor } from "../data/answer";
import type { Answer, VisitItem } from "../domain/visit-item";
import { PRO_WORDS } from "../domain/words";

export async function saveVisit(item: VisitItem, member: string): Promise<Answer> {
  const held = await heldFor(member);
  if (held) return held;
  if (!isId(item.page) || !isId(item.visit) || !isId(item.p?.horse_id)) return { state: "refused", message: "That visit sheet is missing its horse." };
  const finish = item.finish === true;
  const r = await send("pro_visit_save", { p_page: item.page, p_visit: item.visit, p: item.p, p_finish: finish }, PRO_WORDS);
  return answerOf(r, finish ? "Visit finished." : "Visit saved.");
}
