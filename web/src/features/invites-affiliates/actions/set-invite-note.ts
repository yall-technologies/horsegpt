"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

/** Changes the note a member keeps on their own invite. Only they see it. */
export async function setInviteNote(form: FormData) {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("invite_set_label", { p_id: String(form.get("id") ?? ""), p_label: String(form.get("label") ?? "") });
  if (error) console.error("invite note", error.message);
  revalidatePath("/invite");
}
