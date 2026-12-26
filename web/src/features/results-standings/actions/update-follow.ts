"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isUuid } from "@/lib/social-core";
import { LOST, NO_ANSWER, SIGN_IN, sorry, targetIn, text } from "../data/member-forms";
import { newsKeys } from "../data/follow-news";

/** Seen: the runs shown now stop counting as new. Bell: tell me, or don't. */
export async function updateFollow(_: ActionResult, f: FormData): Promise<ActionResult> {
  const t = targetIn(f);
  const id = text(f, "id");
  if (!t || !isUuid(id)) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const bell = text(f, "alerts");
  const keys = bell ? null : await newsKeys(t);
  if (!bell && !keys) return NO_ANSWER;
  const { error } = await sb.rpc("result_follow_update", { p_id: id, p_keys: keys, p_alerts: bell ? bell === "on" : null });
  if (error) return sorry("result follow", error);
  revalidatePath("/results/following");
  return { ok: true, message: bell ? (bell === "on" ? "We'll tell you about new results." : "No more alerts for this one.") : "Marked as seen." };
}
