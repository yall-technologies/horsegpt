"use server";
import { TEXT } from "../config/limits";
import { day, id, text, whole, type Result } from "../domain/form";
import { act, refuse } from "../services/act";

const MOST_DOSES = 1000;
const MOVES: Record<string, string> = {
  accepted: "Accepted. They were told.", declined: "Turned down. They were told.", shipped: "Marked shipped. They were told.", arrived: "Marked as arrived.", cancelled: "Order cancelled.", container_back: "Container is back.",
};

export async function askForSemen(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), kind = String(f.get("kind") ?? ""), needed = day(f, "needed_on"), doses = whole(f, "doses", 1, MOST_DOSES);
  const name = text(f, "ship_name", TEXT.name), address = text(f, "ship_address", TEXT.address);
  if (!booking || !["fresh_cooled", "frozen"].includes(kind)) return refuse("Pick fresh cooled or frozen.");
  if (!needed) return refuse("Pick the day you need it.");
  if (Number.isNaN(doses)) return refuse("Doses should be a whole number.");
  if (!name || !address) return refuse("Add who it ships to and the full address.");
  return act("semen_order_ask", { p_breeding: booking, p_kind: kind, p_doses: doses ?? 1, p_needed: needed, p_name: name, p_address: address, p_phone: text(f, "ship_phone", TEXT.phone), p_note: text(f, "note", TEXT.note) }, "Order sent. The stallion's side was told.");
}
export async function moveSemenOrder(_: Result, f: FormData): Promise<Result> {
  const order = id(f, "order"), to = String(f.get("to") ?? "");
  if (!order || !MOVES[to]) return refuse("Pick what happened.");
  const facts = { answer: text(f, "answer", TEXT.note), courier: text(f, "courier", TEXT.courier), tracking: text(f, "tracking", TEXT.tracking), shipped_on: day(f, "shipped_on") };
  return act("semen_order_move", { p_order: order, p_to: to, p_facts: facts }, MOVES[to]);
}
