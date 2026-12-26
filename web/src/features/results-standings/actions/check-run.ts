"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isUuid } from "@/lib/social-core";
import { LOST, SIGN_IN, sorry, text } from "../data/member-forms";

/** The show says yes or no to a run a rider added. */
export async function checkRun(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = text(f, "id");
  const says = f.getAll("says").at(-1); // the button pressed, else the form's own
  if (!isUuid(id) || (says !== "yes" && says !== "no")) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("app_run_verify", { p_run: id, p_approve: says === "yes" });
  if (error?.message.includes("HG_NOT_PENDING")) return { ok: false, message: "This run isn't waiting any more. Reload the page." };
  if (error?.message.includes("HG_NOT_ALLOWED")) return { ok: false, message: "Only the people who run this show can check it." };
  if (error) return sorry("check run", error);
  revalidatePath("/results/added");
  return { ok: true, message: says === "yes" ? "Confirmed." : "Marked as not right." };
}
