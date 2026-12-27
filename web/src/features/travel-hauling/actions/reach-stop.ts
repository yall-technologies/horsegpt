"use server";
import { reachTripStop } from "../data/trip-stops";
import { uuidOrNull, type FormResult } from "../domain/form";
import { RELOAD, refresh } from "../server/trip-stops-shared";

export async function reachStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "row"), yes = f.get("yes") === "1";
  if (!id) return RELOAD;
  const r = await reachTripStop(id, yes);
  if (!r.ok) return { ok: false, message: r.error };
  refresh(uuidOrNull(f, "trip"));
  return { ok: true, message: yes ? "Marked: you're here." : "Unmarked." };
}
