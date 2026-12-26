"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

export async function removePedigreeNote(form: FormData): Promise<void> {
  const sb = await supabaseServer();
  const { error } = await sb.from("pedigree_notes").delete().eq("id", String(form.get("id") ?? ""));
  if (error) throw new Error("The note wasn't removed");
  revalidatePath("/horses", "layout");
}
