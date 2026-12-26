"use server";
import { TEXT } from "../config/limits";
import { day, id, text, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

const MOVES: Record<string, string> = {
  accepted: "Accepted. They were told.", declined: "Turned down. They were told.", shipped: "Marked shipped. They were told.", arrived: "Marked as arrived.", cancelled: "Order cancelled.", container_back: "Container is back.",
};
export async function moveSemenOrder(_: Result, f: FormData): Promise<Result> {
  const order = id(f, "order"), to = String(f.get("to") ?? "");
  if (!order || !MOVES[to]) return refuse("Pick what happened.");
  const facts = { answer: text(f, "answer", TEXT.note), courier: text(f, "courier", TEXT.courier), tracking: text(f, "tracking", TEXT.tracking), shipped_on: day(f, "shipped_on") };
  return act("semen_order_move", { p_order: order, p_to: to, p_facts: facts }, MOVES[to]);
}
