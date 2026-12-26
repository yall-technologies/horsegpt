"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

const RULES_MAX = 2000;
const refresh = () => revalidatePath("/groups", "layout");
const listOf = (form: FormData, key: string) => form.getAll(key).map((v) => String(v).trim());

export async function saveGroupRules(_: ActionResult, form: FormData): Promise<ActionResult> {
  const group = field(form, "group"), parent = field(form, "parent");
  if (!isUuid(group)) return STALE;
  return told(await send("group_rules_set", {
    p_group: group, p_rules: field(form, "rules").slice(0, RULES_MAX), p_questions: listOf(form, "question").filter(Boolean),
    p_approve: form.get("approve") === "on", p_block_links: form.get("block_links") === "on", p_parent: isUuid(parent) ? parent : null,
  }), "Saved.", refresh);
}
