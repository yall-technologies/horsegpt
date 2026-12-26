"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isUuid } from "@/lib/social-core";
import { LOST, SIGN_IN, sorry, text } from "../data/member-forms";
import { readTell } from "../domain/news";

/** What one follow tells me: which runs, scores hidden until I look, and whether it stays on top. */
export async function chooseFollow(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = text(f, "id");
  if (!isUuid(id)) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("result_follow_choose", { p_id: id, p_tell: readTell(text(f, "tell")), p_quiet: f.get("quiet") === "on", p_pinned: f.get("pinned") === "on" });
  if (error) return sorry("follow choices", error);
  revalidatePath("/results/following");
  return { ok: true, message: "Saved." };
}
