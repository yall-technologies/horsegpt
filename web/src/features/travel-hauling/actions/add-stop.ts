"use server";
import { addTripStop } from "../data/trip-stops";
import { text, uuidOrNull, type FormResult } from "../domain/form";
import { NAME_MAX, RELOAD, refresh, stopIn, listedStop, fromRow } from "../server/trip-stops-shared";

export async function addStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), pick = uuidOrNull(f, "stop");
  if (!trip) return RELOAD;
  const row = pick ? await listedStop(pick) : null;
  if (pick && !row) return { ok: false, message: "That stop isn't on the list any more. Pick another." };
  if (!row && !text(f, "name", NAME_MAX)) return { ok: false, message: "Type a name for the stop, or pick one from the list." };
  // A stop from the list brings its own town, so nothing typed there needs looking up.
  if (row) f.delete("place");
  const typed = await stopIn(f);
  if (typeof typed === "string") return { ok: false, message: typed };
  const stop = row ? { ...typed, ...fromRow(row), phone: typed.phone ?? fromRow(row).phone } : { ...typed, stop_id: null };
  const r = await addTripStop(trip, stop);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(trip);
  return { ok: true, id: r.id, message: `Added ${stop.name}.` };
}
