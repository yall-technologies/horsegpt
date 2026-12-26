"use server";
import { db } from "@core/data/db";
import { isUuid } from "@/lib/social-core";
import type { ActionResult } from "@/components/community/action-form";
import { TRY_AGAIN } from "../domain/problems";
import { field, STALE, told } from "../data/form";

export async function dropComment(_: ActionResult, form: FormData): Promise<ActionResult> {
  const id = field(form, "comment");
  if (!isUuid(id)) return STALE;
  const { sb } = await db();
  const { error } = await sb.from("post_comments").delete().eq("id", id);
  if (error) console.error("drop comment", error.message);
  return told(error ? { ok: false, error: TRY_AGAIN } : { ok: true, data: null }, "Deleted.");
}
