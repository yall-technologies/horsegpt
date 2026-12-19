"use server";
import { revalidatePath } from "next/cache";
import { getMe } from "@core/supabase/server";
import { isUuid } from "../domain/social-core";
import { setHorsePostHidden } from "../feed/horse-posts-data";

export type HorseHideState = { done?: boolean; error?: string };

// Hide a tagged post from one horse's page (row security lets only the horse's owner or a linked parent do it).
export async function horseHideAction(_: HorseHideState, form: FormData): Promise<HorseHideState> {
  if (!(await getMe())) return { error: "Sign in again." };
  const post = String(form.get("post") ?? "");
  const animal = String(form.get("animal") ?? "");
  if (!isUuid(post) || !isUuid(animal)) return { error: "Reload the page and try again." };
  const r = await setHorsePostHidden(post, animal, true);
  if (!r.ok) return { error: "Only this horse's owner can hide posts here." };
  revalidatePath("/horses", "layout");
  return { done: true };
}
