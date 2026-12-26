"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

export async function liveDo(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post"), what = field(form, "what");
  if (!isUuid(post) || (what !== "start" && what !== "end")) return STALE;
  return told(await send("live_do", { p_post: post, p_what: what }), what === "start" ? "You're live." : "The live is over.");
}
