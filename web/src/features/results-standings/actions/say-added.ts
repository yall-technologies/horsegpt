"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isUuid } from "@/lib/social-core";
import { readLiveFlag } from "@core/policy/live-flag";
import { LOST, SIGN_IN, sorry, text } from "../data/member-forms";

/** Right or wrong on a run another member added. */
export async function sayAdded(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = text(f, "id");
  if (!isUuid(id)) return LOST;
  if (!(await readLiveFlag("results_member_checks"))) return { ok: false, message: "Marking results is switched off right now." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const says = f.getAll("says").at(-1);
  const { error } = await sb.rpc("app_run_say", { p_run: id, p_says: says === "right" || says === "wrong" ? says : null });
  if (error) return error.message.includes("HG_NOT_FOUND") ? LOST : sorry("say added", error);
  revalidatePath("/results/added");
  return { ok: true, message: says === "right" || says === "wrong" ? "Thanks. Your mark is saved." : "Your mark is gone." };
}
