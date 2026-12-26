"use server";
import { db } from "@core/data/db";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { problemText } from "../domain/problems";
import { field, STALE, told } from "../data/form";

/** Tells me when somebody I follow, or a page, puts up a post. */
export async function ringBell(_: ActionResult, form: FormData): Promise<ActionResult> {
  const target = field(form, "target"), kind = field(form, "kind") === "profile" ? "profile" : "member";
  if (!isUuid(target)) return STALE;
  const { sb } = await db();
  const { data, error } = await sb.from("follows").update({ alerts: field(form, "on") === "1" }).eq("target_kind", kind).eq("target_id", target).select("id");
  if (error) console.error("ring bell", error.message);
  return told(error || !data?.length ? { ok: false, error: error ? problemText(error.message) : "Follow them first." } : { ok: true, data: null }, "Saved.");
}
