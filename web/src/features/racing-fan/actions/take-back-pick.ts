"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { GONE, SIGN_IN, idIn, sorry } from "../data/said";

export async function takeBackPick(_: ActionResult, f: FormData): Promise<ActionResult> {
  const card = idIn(f, "card");
  if (!card) return GONE;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.from("race_picks").delete().eq("card_id", card).eq("user_id", userId);
  if (error) return sorry("take back", error);
  revalidatePath("/race-picks", "layout");
  return { ok: true, message: "Your pick is taken back." };
}
