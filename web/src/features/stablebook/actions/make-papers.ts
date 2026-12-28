"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { isBreedPapers, paperRefused, type Said } from "../domain/papers";

/** Makes new HorseGPT papers from the horse's page as it is now. Older ones stop being current. */
export async function makePapers(_: Said, form: FormData): Promise<Said> {
  const animal = String(form.get("animal") ?? "");
  const breed = String(form.get("breed_papers") ?? "");
  if (!ownRef(animal) || !isBreedPapers(breed)) return { ok: false, message: "Pick what is true about the breed papers." };
  const { error } = await (await supabaseServer()).rpc("horse_papers_make", { p_animal: animal, p_breed_papers: breed });
  if (error) return { ok: false, message: paperRefused(error.message) };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Papers made. The sheet to print is above." };
}
