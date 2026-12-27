"use server";
import { dropTripStop } from "../data/trip-stops";
import { uuidOrNull, type FormResult } from "../domain/form";
import { RELOAD, refresh } from "../server/trip-stops-shared";

export async function removeStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "row");
  if (!id) return RELOAD;
  const r = await dropTripStop(id);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(uuidOrNull(f, "trip"));
  return { ok: true, message: "Stop removed." };
}
