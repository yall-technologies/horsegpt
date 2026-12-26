"use server";
import { redirect } from "next/navigation";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { send } from "../data/call";
import { field, STALE, told } from "../data/form";

export async function dropSet(_: ActionResult, form: FormData): Promise<ActionResult> {
  const set = field(form, "set");
  if (!isUuid(set)) return STALE;
  const r = told(await send("set_drop", { p_set: set }), "Deleted. The posts in it are still up.");
  if (r?.ok) redirect("/feed/sets");
  return r;
}
