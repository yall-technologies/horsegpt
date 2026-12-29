"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { GONE, idIn, sorry } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

export async function voteRace(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const card = idIn(f, "card");
  if (!card) return GONE;
  const { sb } = await db();
  const { error } = await sb.rpc("race_vote", { p_card: card });
  if (error) return sorry("vote", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "That's your race of the day." };
}
