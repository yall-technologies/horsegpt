"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";

export async function removeHeight(_: StoryState, form: FormData): Promise<StoryState> {
  const id = String(form.get("id") ?? "");
  if (!ownRef(id)) return { ok: false, message: "That height isn't on the horse any more." };
  const { data, error } = await (await supabaseServer()).from("horse_heights").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, message: "It wasn't removed. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Height removed." };
}
