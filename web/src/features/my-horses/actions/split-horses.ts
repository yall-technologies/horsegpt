"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";

/** Takes two copies apart again and puts back what was moved. */
export async function splitHorses(_: StoryState, form: FormData): Promise<StoryState> {
  const { error } = await (await supabaseServer()).rpc("horse_unmerge", { p_merge: String(form.get("merge") ?? "") });
  if (error) return { ok: false, message: error.message.includes("HG_NOT_ALLOWED") ? "These are already apart. Reload the page." : "Nothing changed. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Taken apart. The other copy is back on your list." };
}
