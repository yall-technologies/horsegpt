"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { isUuid } from "@/lib/social-core";
import { readSeen } from "../domain/added";
import { LOST, SIGN_IN, sorry, text } from "../data/member-forms";

/** Who can see a run I added. */
export async function setRunSeen(_: ActionResult, f: FormData): Promise<ActionResult> {
  const [id, seen] = [text(f, "id"), readSeen(text(f, "seen"))];
  if (!isUuid(id) || !seen) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("app_runs").update({ visibility: seen }).eq("id", id).eq("owner_id", userId).select("id");
  if (error) return sorry("added run seen", error);
  if (!data.length) return LOST;
  revalidatePath("/results/added");
  return { ok: true, message: seen === "private" ? "Only you see this run now." : seen === "team" ? "Your horse's team sees this run now." : "All members see this run now and can confirm it." };
}
