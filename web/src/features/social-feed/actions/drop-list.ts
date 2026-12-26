"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

export async function dropList(_: ActionResult, form: FormData): Promise<ActionResult> {
  const list = field(form, "list");
  if (!isUuid(list)) return STALE;
  return told(await send("social_list_drop", { p_list: list }), "List deleted. Posts you shared with it are now only yours.");
}
