"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isUuid } from "@/lib/social-core";
import { LOST, SIGN_IN, runIn, sorry, text } from "../data/member-forms";
import { runHref } from "../domain/run-key";

/** Takes my video off a run. The post it came from stays up. */
export async function dropRunVideo(_: ActionResult, f: FormData): Promise<ActionResult> {
  const name = runIn(f);
  const post = text(f, "post");
  if (!name || !isUuid(post)) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("result_video_drop", { p_post: post });
  if (error) return sorry("run video off", error);
  revalidatePath(runHref(name));
  return { ok: true, message: "It's off this run. Your post is still up." };
}
