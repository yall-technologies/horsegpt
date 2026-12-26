"use server";
import { YEARS_AHEAD } from "../config/limits";
import { id, whole, refuse, type Result } from "../domain/form";
import { act } from "../services/act";

/** The same mare again after she came up open or lost her foal, with no new stud fee. */
export async function rebreed(_: Result, f: FormData): Promise<Result> {
  const booking = id(f, "booking"), now = new Date().getUTCFullYear();
  const year = whole(f, "year", now - YEARS_AHEAD, now + YEARS_AHEAD);
  if (!booking || !year) return refuse("Pick the season.");
  return act("breeding_rebreed", { p_breeding: booking, p_year: year }, `Rebreed saved for ${year}.`);
}
