"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

/** Helps a post reach more people. A member has a few each week. */
export async function boostPost(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post");
  if (!isUuid(post)) return STALE;
  const r = await send<number>("post_boost", { p_post: post });
  return told(r, r.ok ? `Boosted. ${r.data === 0 ? "That was your last one this week." : `You have ${r.data} left this week.`}` : "");
}
