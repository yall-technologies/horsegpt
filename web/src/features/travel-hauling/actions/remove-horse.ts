"use server";
import { dropTripHorse } from "../data/trip-horses";
import { uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/trip-horses-shared";

export async function removeHorseAction(_: FormResult, f: FormData): Promise<FormResult> {
  const row = uuidOrNull(f, "row");
  if (!row) return { ok: false, message: "Reload the page and try again." };
  const r = await dropTripHorse(row);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(f);
  return { ok: true, message: "Horse taken off the trip." };
}
