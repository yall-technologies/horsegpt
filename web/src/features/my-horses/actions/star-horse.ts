"use server";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";

/** Stars a horse on my account, so the star shows on every phone and computer I sign in on. */
export async function starHorse(animal: string, on: boolean): Promise<boolean> {
  if (!ownRef(animal)) return false;
  const { error } = await (await supabaseServer()).rpc("horse_star", { p_animal: animal, p_on: on });
  return !error;
}
