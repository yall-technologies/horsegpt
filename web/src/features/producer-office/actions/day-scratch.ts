"use server";
import { change } from "../data/call";
import { LOST, TEXT, id, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function scratchEntryAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const event = id(f, "event");
  const entry = id(f, "entry");
  if (!event || !entry) return said(false, LOST);
  const reason = text(f, "typed", TEXT.line) || text(f, "reason", TEXT.line);
  if (!reason) return said(false, "Pick a reason or type one.");
  return after(await change("entry_scratch", { p_entry: entry, p_reason: reason }), "Scratched.", event);
}
