"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

export async function setPut(_: ActionResult, form: FormData): Promise<ActionResult> {
  const set = field(form, "set"), post = field(form, "post"), on = field(form, "on") === "1";
  return isUuid(set) && isUuid(post) ? told(await send("set_put", { p_set: set, p_post: post, p_on: on }), on ? "It's in." : "Taken out.") : STALE;
}
