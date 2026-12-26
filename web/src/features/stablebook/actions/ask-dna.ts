"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { paperRefused, type Said } from "../domain/papers";

/** Asks staff to arrange a DNA parentage test. No money is taken. */
export async function askDna(_: Said, form: FormData): Promise<Said> {
  const animal = String(form.get("animal") ?? "");
  const lab = String(form.get("lab") ?? "");
  if (!ownRef(animal) || !lab) return { ok: false, message: "Pick a lab first." };
  const { error } = await (await supabaseServer()).rpc("horse_dna_ask", { p_animal: animal, p_lab: lab });
  if (error) return { ok: false, message: paperRefused(error.message) };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Asked. You get a notice when it’s time to send the sample." };
}
