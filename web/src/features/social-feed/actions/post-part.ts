"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const DONE: Record<string, string> = {
  remind: "We'll tell you when it starts.", unremind: "No reminder.", ask_speaker: "Asked. They show here once they say yes.", ask_moderator: "Asked to help with the chat.", yes: "You're in.", no: "Turned down.", out: "Taken off.",
};

/** A part in a post: a reminder for a live, being a guest or helper on one, or a yes to a post made together. */
export async function postPart(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post"), what = field(form, "what"), who = field(form, "person");
  if (!isUuid(post) || !(what in DONE) || ((what === "out" || what.startsWith("ask")) && !isUuid(who))) return STALE;
  return told(await send("post_part", { p_post: post, p_what: what, p_user: isUuid(who) ? who : null }), DONE[what] ?? "");
}
