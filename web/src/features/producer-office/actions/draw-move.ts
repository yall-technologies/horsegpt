"use server";
import { change } from "../data/call";
import { id, LOST, num, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

/** Moves a rider in the draw, or slots in a late entry (no number = at the end). */
export async function moveDrawAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const entry = id(f, "entry"), to = num(f, "to");
  if (!entry) return said(false, "Pick the rider.");
  if (text(f, "to") && (to === null || !Number.isInteger(to) || to < 1)) return said(false, "The spot should be a number, like 4.");
  const r = await change<number>("draw_move", { p_entry: entry, p_to: to, p_why: text(f, "why") || null });
  return after(r, r.ok ? `Now in spot ${Number(r.id)}.` : LOST, id(f, "event"));
}
