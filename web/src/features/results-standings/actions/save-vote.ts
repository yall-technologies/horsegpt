"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { readLiveFlag } from "@core/policy/live-flag";
import { runHref, runKey } from "../domain/run-key";
import { LOST, SIGN_IN, runIn, sorry } from "../data/member-forms";

export async function saveVote(_: ActionResult, f: FormData): Promise<ActionResult> {
  const name = runIn(f);
  if (!name) return LOST;
  if (!(await readLiveFlag("results_member_checks"))) return { ok: false, message: "Marking results is switched off right now." };
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const says = f.getAll("says").at(-1); // the button pressed, else the form's own
  const { error } = await sb.rpc("result_vote_save", { p_run_key: runKey(name), p_says: says === "right" || says === "wrong" ? says : null });
  if (error) return sorry("result vote", error);
  revalidatePath(runHref(name));
  return { ok: true, message: says === "right" ? "Thanks. You marked this result right." : says === "wrong" ? "Thanks. Tell us what's wrong below so we can fix it." : "Your mark is gone." };
}
