"use server";
import { change } from "../data/call";
import { id, ids, LOST, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

/** Puts ticked entries of the first class into a side pot. */
export async function enterRoundAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const cls = id(f, "class"), entries = ids(f, "entry");
  if (!cls) return said(false, LOST);
  if (!entries.length) return said(false, "Tick at least one entry.");
  const r = await change<number>("class_ride_enter", { p_class: cls, p_entries: entries });
  return after(r, r.ok && !Number(r.id) ? "Those riders were already in." : "Put into the side pot.", id(f, "event"));
}
