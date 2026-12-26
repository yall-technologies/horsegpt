"use server";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

export async function putOnList(_: ActionResult, form: FormData): Promise<ActionResult> {
  const list = field(form, "list"), person = field(form, "person");
  if (!isUuid(list) || !isUuid(person)) return STALE;
  const on = field(form, "on") === "1";
  return told(await send("social_list_put", { p_list: list, p_user: person, p_on: on }), on ? "Added." : "Taken off.");
}
