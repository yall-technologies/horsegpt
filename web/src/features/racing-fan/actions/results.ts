"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { RUNNERS_MAX } from "../config/limits";
import { runnersOf } from "../data/races";
import { GONE, idIn, sorry, text } from "./said";

/** The finish as typed: 1 is the winner, and two horses may share a place. */
export async function saveResults(_: ActionResult, f: FormData): Promise<ActionResult> {
  const card = idIn(f, "card");
  if (!card) return GONE;
  const finish: Record<string, number> = {};
  for (const e of (await runnersOf(card)).rows) {
    const v = text(f, `pos-${e.id}`);
    if (!v) continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > RUNNERS_MAX) return { ok: false, message: `Finish for ${e.horse_name} must be a number 1 to ${RUNNERS_MAX}.` };
    finish[e.id] = n;
  }
  if (!Object.values(finish).includes(1)) return { ok: false, message: "Enter at least the winner (1)." };
  const { sb } = await db();
  const { error } = await sb.rpc("race_card_results", { p_card: card, p_finish: finish });
  if (error) return sorry("results", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "Results saved. Everybody's picks are scored." };
}

export async function confirmResults(_: ActionResult, f: FormData): Promise<ActionResult> {
  const card = idIn(f, "card"), agrees = f.get("agrees") === "1";
  if (!card) return GONE;
  const { sb } = await db();
  const { error } = await sb.rpc("race_confirm", { p_card: card, p_agrees: agrees });
  if (error) return sorry("confirm", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: agrees ? "Thanks. You said these results are right." : "Thanks. You said these results are wrong." };
}

export async function voteRace(_: ActionResult, f: FormData): Promise<ActionResult> {
  const card = idIn(f, "card");
  if (!card) return GONE;
  const { sb } = await db();
  const { error } = await sb.rpc("race_vote", { p_card: card });
  if (error) return sorry("vote", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "That's your race of the day." };
}
