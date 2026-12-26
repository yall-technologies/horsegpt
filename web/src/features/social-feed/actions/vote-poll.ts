"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, told } from "../data/form";

export async function votePoll(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post"), choice = Number(field(form, "choice"));
  if (!isUuid(post) || !Number.isInteger(choice) || choice < 1) return { ok: false, message: "Pick an answer first." };
  return told(await send("poll_vote", { p_post: post, p_choice: choice }), "Your vote is in.");
}
