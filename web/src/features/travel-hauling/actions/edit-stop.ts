"use server";
import { editTripStop } from "../data/trip-stops";
import { text, uuidOrNull, type FormResult } from "../domain/form";
import { NAME_MAX, RELOAD, refresh, stopIn } from "../server/trip-stops-shared";

export async function editStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), id = uuidOrNull(f, "row");
  if (!trip || !id) return RELOAD;
  if (!text(f, "name", NAME_MAX)) return { ok: false, message: "Type a name for the stop." };
  const stop = await stopIn(f);
  if (typeof stop === "string") return { ok: false, message: stop };
  const r = await editTripStop(id, stop);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  return { ok: true, id: r.id, message: `Saved ${stop.name}.` };
}
