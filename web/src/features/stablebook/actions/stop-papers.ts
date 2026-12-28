"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import { paperRefused, type Said } from "../domain/papers";

/** Stops papers, so their code tells anyone who checks not to rely on them. */
export async function stopPapers(_: Said, form: FormData): Promise<Said> {
  const paper = String(form.get("paper") ?? "");
  if (!ownRef(paper)) return { ok: false, message: "Reload the page and try again." };
  const { error } = await (await supabaseServer()).rpc("horse_papers_stop", { p_paper: paper });
  if (error) return { ok: false, message: paperRefused(error.message) };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Stopped. Anyone who checks the code now sees that." };
}
