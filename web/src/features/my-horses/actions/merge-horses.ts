"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { mergeDone, mergeRefusal } from "../domain/merge-words";
import type { StoryState } from "../domain/milestone";

/** Folds another copy of the same horse into this one. The database checks the owner and remembers every line it moves. */
export async function mergeHorses(_: StoryState, form: FormData): Promise<StoryState> {
  const kept = String(form.get("animal") ?? "");
  const copy = String(form.get("copy") ?? "");
  if (!ownRef(copy)) return { ok: false, message: "Pick the other copy first." };
  const { data, error } = await (await supabaseServer()).rpc("horse_merge", { p_kept: kept, p_copy: copy });
  if (error) return { ok: false, message: mergeRefusal(error.message) };
  revalidatePath("/horses", "layout");
  const did = data as { moved: number; left: number };
  return { ok: true, message: mergeDone(did.moved, did.left) };
}
