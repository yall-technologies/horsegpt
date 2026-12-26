"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { LOST, NO_ANSWER, SIGN_IN, sorry, targetIn, text } from "../data/member-forms";
import { newsKeys } from "../data/follow-news";

export async function follow(_: ActionResult, f: FormData): Promise<ActionResult> {
  const t = targetIn(f);
  if (!t) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const keys = await newsKeys(t);
  if (!keys) return NO_ANSWER;
  const { error } = await sb.rpc("result_follow_save", { p_kind: t.kind, p_src: t.src, p_ref: t.ref, p_name: text(f, "name") || t.ref, p_keys: keys });
  if (error) return sorry("result follow", error);
  revalidatePath("/results", "layout");
  return { ok: true, message: "You follow this now. New results show under Following." };
}
