"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

/** Turn off an invite link that hasn't been used yet. */
export async function revokeInvite(form: FormData) {
  const sb = await supabaseServer();
  await sb.rpc("revoke_invite", { p_id: String(form.get("id") ?? "") });
  revalidatePath("/invite");
  revalidatePath("/admin/invites");
}
