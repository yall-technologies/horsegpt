"use server";
import { after, saveRow } from "@core/data/rows";
import { day, id, LOST, pick, say, type FormResult } from "@core/forms/read";
import { GONE, keysOf } from "../config/limits";

/** The hay is all fed or sold: it leaves the total and stays in the list. */
export async function hayGone(_: FormResult, f: FormData): Promise<FormResult> {
  const lot = id(f, "id"), on = day(f, "gone_on"), how = pick(f, "gone_how", keysOf(GONE));
  if (!lot || !how) return say(false, LOST);
  if (!on) return say(false, "Pick the day it was gone.");
  return after(await saveRow("hayfield_lots", lot, { gone_on: on, gone_how: how }), "Taken off your hay on hand.", "/hay", "/hay/stock");
}
