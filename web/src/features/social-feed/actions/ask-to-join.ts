"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const NOTE_MAX = 300;
const refresh = () => revalidatePath("/groups", "layout");
const listOf = (form: FormData, key: string) => form.getAll(key).map((v) => String(v).trim());

export async function askToJoin(_: ActionResult, form: FormData): Promise<ActionResult> {
  const group = field(form, "group");
  if (!isUuid(group)) return STALE;
  return told(await send("group_ask", { p_group: group, p_note: field(form, "note").slice(0, NOTE_MAX) || null, p_answers: listOf(form, "answer") }), "You asked to join. A group admin will say yes or no.", refresh);
}
