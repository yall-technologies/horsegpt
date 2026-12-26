"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { LOST, SIGN_IN, sorry, targetIn } from "../data/member-forms";

export async function unfollow(_: ActionResult, f: FormData): Promise<ActionResult> {
  const t = targetIn(f);
  if (!t) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("result_follow_drop", { p_kind: t.kind, p_src: t.src, p_ref: t.ref });
  if (error) return sorry("result unfollow", error);
  revalidatePath("/results", "layout");
  return { ok: true, message: "You don't follow these results any more." };
}
