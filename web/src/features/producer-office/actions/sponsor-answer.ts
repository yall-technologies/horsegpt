"use server";
import { change } from "../data/call";
import { LOST, id, on, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function answerSponsorAsk(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const ask = id(f, "id");
  const yes = text(f, "answer") === "yes";
  if (!eventId || !ask) return said(false, LOST);
  const r = await change("sponsor_ask_answer", { p_id: ask, p_yes: yes, p_add_money: yes && on(f, "add_money") });
  return after(r, yes ? "They are on your sponsor list now." : "Answered no.", eventId, "/sponsors");
}
