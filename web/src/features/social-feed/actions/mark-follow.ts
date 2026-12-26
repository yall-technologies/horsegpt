"use server";
import { db } from "@core/data/db";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { problemText } from "../domain/problems";
import { field, STALE, told } from "../data/form";

/** Marks somebody I follow as a favorite, or rings the bell when they post. */
export async function markFollow(_: ActionResult, form: FormData): Promise<ActionResult> {
  const target = field(form, "target"), what = field(form, "what");
  const kind = field(form, "kind") === "profile" ? "profile" : "member";
  if (!isUuid(target) || (what !== "favorite" && what !== "alerts")) return STALE;
  const { sb } = await db();
  const { data, error } = await sb.from("follows").update({ [what]: field(form, "on") === "1" }).eq("target_kind", kind).eq("target_id", target).select("id");
  if (error) console.error("mark follow", error.message);
  return told(error || !data?.length ? { ok: false, error: error ? problemText(error.message) : "Follow them first." } : { ok: true, data: null }, "Saved.");
}
