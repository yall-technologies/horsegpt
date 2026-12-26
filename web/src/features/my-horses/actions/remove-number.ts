"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { numberRefused, type NumberState } from "../domain/number-words";

export async function removeNumber(_: NumberState, form: FormData): Promise<NumberState> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("animal_identifier_remove", { p_id: String(form.get("id") ?? "") });
  if (error) return { ok: false, message: numberRefused(error.code) };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Removed." };
}
