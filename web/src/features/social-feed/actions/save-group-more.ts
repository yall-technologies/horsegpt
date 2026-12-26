"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

/** Who the group is for, posts without a name, and its topics (one on a line). */
export async function saveGroupMore(_: ActionResult, form: FormData): Promise<ActionResult> {
  const group = field(form, "group");
  if (!isUuid(group)) return STALE;
  const topics = field(form, "topics").split("\n").map((t) => t.trim()).filter(Boolean);
  return told(await send("group_more_set", { p_group: group, p_members_only: form.get("members") === "on", p_anonymous: form.get("nameless") === "on", p_topics: topics }), "Saved.", () => revalidatePath("/groups", "layout"));
}
