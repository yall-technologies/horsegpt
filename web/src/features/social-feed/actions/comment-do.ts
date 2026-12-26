"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const DONE: Record<string, string> = { like: "", unlike: "", pin: "Pinned to the top.", unpin: "Unpinned.", tuck: "Hidden from everyone but the two of you.", untuck: "Everyone can see it again." };

export async function commentDo(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = field(form, "comment"), what = field(form, "what");
  if (!isUuid(id) || !(what in DONE)) return STALE;
  return told(await send("comment_do", { p_id: id, p_what: what }), DONE[what] ?? "");
}
