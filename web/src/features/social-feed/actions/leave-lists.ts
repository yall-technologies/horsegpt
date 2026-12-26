"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

export async function leaveLists(_: ActionResult, form: FormData): Promise<ActionResult> {
  const owner = field(form, "owner");
  if (!isUuid(owner)) return STALE;
  return told(await send("social_lists_leave", { p_owner: owner }), "You're off every list they keep. They aren't told.");
}
