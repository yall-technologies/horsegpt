"use server";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const DONE: Record<string, string> = {
  archive: "Archived. Only you can see it now.", delete: "Deleted. You can bring it back from Recently deleted.", restore: "It's back.",
  approve: "It's up.", refuse: "Sent back to the member's drafts.", remove: "Taken out of the group.", pin: "Pinned to the top.", unpin: "Unpinned.",
};

/** Archive, delete, bring back, pin, or answer a post waiting in a group. */
export async function postDo(_: ActionResult, form: FormData): Promise<ActionResult> {
  const post = field(form, "post"), what = field(form, "what");
  if (!isUuid(post) || !(what in DONE)) return STALE;
  const r = told(await send("post_do", { p_post: post, p_what: what }), DONE[what] ?? "");
  if (r?.ok && field(form, "leave") === "1") redirect("/feed");
  return r;
}
