"use server";
import { change } from "../data/call";
import { id, ids, isUuid, said, text, TEXT, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

/** Draws the ticked entries next to each other, or lets a group draw apart. */
export async function togetherAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const apart = text(f, "apart") === "1";
  const entries = apart ? text(f, "group", TEXT.body).split(",").filter(isUuid) : ids(f, "entry");
  if (!entries.length) return said(false, "Tick the entries first.");
  const r = await change("draw_together", { p_entries: entries, p_on: !apart });
  return after(r, apart ? "They draw apart now." : "Saved. They'll be side by side the next time you draw.", id(f, "event"));
}
