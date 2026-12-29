"use server";
import { change } from "../data/call";
import { LOST, id, num, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function giveBackNumbersAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const event = id(f, "event");
  if (!event) return said(false, LOST);
  const by = text(f, "by");
  const start = num(f, "start");
  if (by !== "rider" && by !== "horse") return said(false, "Pick one number for each rider or each horse.");
  if (start == null || !Number.isInteger(start) || start < 1) return said(false, "Start at a whole number, like 1 or 101.");
  const r = await change<number>("back_numbers_give", { p_event: event, p_by: by, p_start: start });
  const n = r.ok ? Number(r.id) : 0;
  return after(r, n ? `Back numbers given to ${n} ${n === 1 ? "entry" : "entries"}.` : "Every entry already has a back number.", event);
}
