"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

export async function repost(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post");
  if (!isUuid(post)) return STALE;
  const r = await send("post_write", { p: { id: crypto.randomUUID(), body: "Reposted", quote: post, audience: "everyone" } }, "You've posted a lot today. You can post again tomorrow.");
  return told(r, "Reposted to everyone.");
}
