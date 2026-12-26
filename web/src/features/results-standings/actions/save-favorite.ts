"use server";
import { revalidatePath } from "next/cache";
import { db } from "@core/data/db";
import type { ActionResult } from "@/components/community/action-form";
import { runHref, runKey } from "../domain/run-key";
import { LOST, SIGN_IN, runIn, sorry } from "../data/member-forms";

export async function saveFavorite(_: ActionResult, f: FormData): Promise<ActionResult> {
  const name = runIn(f);
  if (!name) return LOST;
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const off = f.get("off") === "1";
  const { error } = await sb.rpc("result_favorite_save", { p_event_key: `${name.src}:${name.event_ref}`, p_run_key: off ? null : runKey(name) });
  if (error) return sorry("result favorite", error);
  revalidatePath(runHref(name));
  return { ok: true, message: off ? "Your pick is gone." : "That's your run of the show." };
}
