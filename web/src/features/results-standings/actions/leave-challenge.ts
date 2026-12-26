"use server";
import { redirect } from "next/navigation";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isUuid } from "@/lib/social-core";
import { LOST, SIGN_IN, sorry, text } from "../data/member-forms";

/** Leaves a challenge. The member who started it ends it for everyone. */
export async function leaveChallenge(_: ActionResult, f: FormData): Promise<ActionResult> {
  const id = text(f, "id");
  if (!isUuid(id)) return LOST;
  if (text(f, "sure") !== "yes") return { ok: false, message: "Tick the box first." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("result_challenge_leave", { p_id: id });
  if (error) return sorry("challenge leave", error);
  redirect("/results/challenges");
}
