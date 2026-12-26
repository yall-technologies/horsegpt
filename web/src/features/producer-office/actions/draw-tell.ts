"use server";
import { change } from "../data/call";
import { id, LOST, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function tellDrawAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const cls = id(f, "class");
  if (!cls) return said(false, LOST);
  const r = await change<number>("draw_tell", { p_class: cls });
  return after(r, r.ok && !Number(r.id) ? "Posted. Nobody new needed a notice." : "Riders were told the draw is up.", id(f, "event"));
}
