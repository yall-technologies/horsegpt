"use server";
import { revalidatePath } from "next/cache";
import { call } from "@features/social-feed/server";
import { isUuid } from "@features/social-feed";
import { parseScore } from "@features/social-feed";
import type { FormState } from "@features/social-feed";

// Fan games: points only. No money, no prizes.
export async function pickAction(_: FormState, form: FormData): Promise<FormState> {
  const event = String(form.get("event") ?? "");
  const horse = String(form.get("horse") ?? "").trim().slice(0, 120);
  const rider = String(form.get("rider") ?? "").trim().slice(0, 120);
  if (!isUuid(event) || !horse) return { error: "Reload the page and try again." };
  const r = await call<number>("fantasy_pick", { p_event: event, p_horse: horse, p_rider: rider || null, p_remove: form.get("remove") === "1" });
  if (!r.ok) return { error: r.error };
  revalidatePath("/fan");
  return { done: true };
}

export async function scoreAction(_: FormState, form: FormData): Promise<FormState> {
  const run = String(form.get("run") ?? "");
  const score = parseScore(form.get("score"));
  if (!isUuid(run)) return { error: "Reload the page and try again." };
  if (score == null) return { error: "Enter a score from 0 to 1000, like 72.5." };
  const r = await call("fan_score_set", { p_result: run, p_score: score });
  if (!r.ok) return { error: r.error };
  revalidatePath("/fan");
  return { done: true };
}
