"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { readLiveFlag } from "@core/policy/live-flag";
import { LOST, SIGN_IN, runIn, sorry, text } from "../data/member-forms";
import { runHref, runKey } from "../domain/run-key";

export async function cheer(_: ActionResult, f: FormData): Promise<ActionResult> {
  const name = runIn(f);
  if (!name) return LOST;
  if (!(await readLiveFlag("results_cheers"))) return { ok: false, message: "Cheers are switched off right now." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const on = text(f, "off") !== "1";
  const { error } = await sb.rpc("result_cheer_save", { p_run_key: runKey(name), p_on: on });
  if (error) return sorry("run cheer", error);
  revalidatePath(runHref(name));
  return { ok: true, message: on ? "You cheered this run." : "Your cheer is gone." };
}
