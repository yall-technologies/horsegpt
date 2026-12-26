"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";

export async function removeFollower(_: StoryState, form: FormData): Promise<StoryState> {
  const animal = String(form.get("animal") ?? "");
  const user = String(form.get("user") ?? "");
  if (!ownRef(animal) || !ownRef(user)) return { ok: false, message: "They don't follow this horse any more." };
  const { error } = await (await supabaseServer()).rpc("horse_follower_remove", { p_animal: animal, p_user: user });
  if (error) return { ok: false, message: error.message.includes("Only an owner") ? "Only an owner can take a follower off." : "That didn't work. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Taken off. They aren't told." };
}
