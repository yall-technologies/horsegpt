"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";

/** Removes a group or a saved search. The horses themselves stay. */
export async function removeList(_: StoryState, form: FormData): Promise<StoryState> {
  const id = String(form.get("list") ?? "");
  if (!ownRef(id)) return { ok: false, message: "That one is already gone." };
  const { error } = await (await supabaseServer()).from("horse_lists").delete().eq("id", id);
  if (error) return { ok: false, message: "It wasn't removed. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Removed. Your horses are still here." };
}
