"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { GONE, SIGN_IN, idIn, sorry } from "../data/said";
import { OFF, raceOn } from "../data/race-on";

export async function takeBackPick(_: ActionResult, f: FormData): Promise<ActionResult> {
  if (!(await raceOn())) return OFF;
  const card = idIn(f, "card");
  if (!card) return GONE;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("race_picks").delete().eq("card_id", card).eq("user_id", userId).select("id");
  if (error) return sorry("take back", error);
  // The page stays as it is, so the reason can be read.
  if (!data?.length) return { ok: false, message: "Nothing was taken back. Picks are closed for this race, or your pick was already gone." };
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "Your pick is taken back." };
}
