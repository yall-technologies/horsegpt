"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { GONE, idIn, sorry } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

export async function confirmResults(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const card = idIn(f, "card"), agrees = f.get("agrees") === "1";
  if (!card) return GONE;
  const { sb } = await db();
  const { error } = await sb.rpc("race_confirm", { p_card: card, p_agrees: agrees });
  if (error) return sorry("confirm", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: agrees ? "Thanks. You said these results are right." : "Thanks. You said these results are wrong." };
}
