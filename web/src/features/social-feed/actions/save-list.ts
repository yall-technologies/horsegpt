"use server";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, told } from "../data/form";

const NAME_MAX = 40;

export async function saveList(_: ActionResult, form: FormData): Promise<ActionResult> {
  const inner = field(form, "inner") === "1";
  const name = inner ? "Inner Circle" : field(form, "name").slice(0, NAME_MAX);
  if (!name) return { ok: false, message: "Give the list a name." };
  return told(await send("social_list_save", { p_name: name, p_inner: inner }), `${name} is ready. Add people to it below.`);
}
