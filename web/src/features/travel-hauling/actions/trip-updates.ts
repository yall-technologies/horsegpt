"use server";
import { revalidatePath } from "next/cache";
import { addUpdate } from "../data/trip-people";
import { numberIn, textOrNull, uuidOrNull, type FormResult } from "../domain/form";
import { isKey, UPDATE_KINDS } from "../domain/words";

const BODY_MAX = 500, MAX_LAT = 90, MAX_LNG = 180;

export async function checkInAction(_: FormResult, f: FormData): Promise<FormResult> {
  const trip = uuidOrNull(f, "trip"), kind = f.get("kind");
  if (!trip || !isKey(UPDATE_KINDS, kind)) return { ok: false, message: "Pick a check-in button." };
  const body = textOrNull(f, "note", BODY_MAX);
  if (kind === "note" && !body) return { ok: false, message: "Write your note first." };
  const lat = numberIn(f, "lat", -MAX_LAT, MAX_LAT, false), lng = numberIn(f, "lng", -MAX_LNG, MAX_LNG, false);
  const here = typeof lat === "number" && typeof lng === "number";
  const r = await addUpdate(trip, { kind, body, lat: here ? lat : null, lng: here ? lng : null });
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath(`/travel/trips/${trip}`);
  revalidatePath("/travel");
  return { ok: true, id: r.id, message: `Sent: ${UPDATE_KINDS[kind]}.` };
}
