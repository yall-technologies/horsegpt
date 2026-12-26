"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

export async function editComment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = field(form, "comment");
  if (!isUuid(id)) return STALE;
  return told(await send("comment_edit", { p_id: id, p_body: field(form, "body") }), "Changed.");
}
