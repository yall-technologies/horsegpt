"use server";
import { keepStop, unkeepStop } from "../data/stop-extras";
import { no, uuidOrNull, type FormResult } from "../domain/form";
import { GONE, refresh } from "../server/stops-shared";

export async function keepStopAction(_: FormResult, f: FormData): Promise<FormResult> {
  const stop = uuidOrNull(f, "stop"), keep = f.get("keep") === "1";
  if (!stop) return no(GONE);
  const r = await (keep ? keepStop(stop) : unkeepStop(stop));
  if (!r.ok) return no(r.error);
  refresh(stop);
  return { ok: true, message: keep ? "Saved to your stops." : "Taken off your stops." };
}
