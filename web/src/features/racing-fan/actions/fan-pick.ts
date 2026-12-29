"use server";
import { revalidatePath } from "next/cache";
import { call } from "@/lib/data/groups";
import { isUuid } from "@/lib/social-core";
import type { FormState } from "@/app/(app)/groups/actions";
import { HORSE_MAX } from "../config/limits";
import { OFF_NOTE, raceOn } from "../data/race-on";

// Fan stable: pick or take off one pair. Points only: no money, no prizes.
export async function pickAction(_: FormState, form: FormData): Promise<FormState> {
  if (!(await raceOn())) return { error: OFF_NOTE };
  const event = String(form.get("event") ?? "");
  const horse = String(form.get("horse") ?? "").trim().slice(0, HORSE_MAX);
  const rider = String(form.get("rider") ?? "").trim().slice(0, HORSE_MAX);
  if (!isUuid(event) || !horse) return { error: "Reload the page and try again." };
  const r = await call<number>("fantasy_pick", { p_event: event, p_horse: horse, p_rider: rider || null, p_remove: form.get("remove") === "1" });
  if (!r.ok) return { error: r.error };
  revalidatePath("/fan");
  return { done: true };
}
