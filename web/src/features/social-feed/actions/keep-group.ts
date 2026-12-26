"use server";
import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

/** Keeps a group at the top of my list, or lets it go back in line. */
export async function keepGroup(_: ActionResult, form: FormData): Promise<ActionResult> {
  const group = field(form, "group"), on = field(form, "on") === "1";
  return isUuid(group) ? told(await send("group_keep", { p_group: group, p_on: on }), on ? "It stays at the top of your groups." : "Back in line.", () => revalidatePath("/groups", "layout")) : STALE;
}
