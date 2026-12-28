"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

/** Shares a folder with somebody, stops sharing it, or leaves it. */
export async function setPerson(_: ActionResult, form: FormData): Promise<ActionResult> {
  const set = field(form, "set"), who = field(form, "person"), on = field(form, "on") === "1";
  return isUuid(set) && isUuid(who) ? told(await send("set_person", { p_set: set, p_user: who, p_on: on }), on ? "Shared. Anybody who left it before is asked first." : "Done.") : STALE;
}
