"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isUuid } from "@/lib/social-core";
import { LOST, SIGN_IN, sorry, text } from "../data/member-forms";

/** Ask the show to confirm a run I added. */
export async function askShow(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = text(f, "id");
  if (!isUuid(id)) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("app_run_request_verify", { p_run: id });
  if (error) return error.message.includes("HG_NOT_FOUND") ? LOST : sorry("ask show", error);
  revalidatePath("/results/added");
  return { ok: true, message: "Asked. The show finds it in this list on their side." };
}
