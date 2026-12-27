"use server";
import { moveTripStop } from "../data/trip-stops";
import { uuidOrNull, type FormResult } from "../domain/form";
import { RELOAD, refresh } from "../server/trip-stops-shared";

export async function moveStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), id = uuidOrNull(f, "row"), by = f.get("by") === "up" ? -1 : 1;
  if (!trip || !id) return RELOAD;
  const r = await moveTripStop(trip, id, by);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  return { ok: true, message: "Order saved." };
}
