"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";

// Take a file off a horse's Files tab. Nothing is deleted: the file is untied from the horse (uploads.animal_id = null)
// and stays in the member's Uploads, where it can be linked again. Only the person who added the file can do this
// (uploads_update_own row security; members may update animal_id).
export async function removeHorseFileAction(uploadId: string, horseRef: string): Promise<{ ok: boolean; message: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(uploadId)) return { ok: false, message: "That file isn't there any more." };
  try {
    const sb = await supabaseServer();
    const me = (await sb.auth.getUser()).data.user?.id;
    if (!me) return { ok: false, message: "Sign in again to change files." };
    const { data, error } = await sb.from("uploads").update({ animal_id: null }).eq("id", uploadId).eq("owner_id", me).select("id");
    if (error) return { ok: false, message: "That didn't change. Check your signal and try again." };
    if (!data?.length) return { ok: false, message: "Only the person who added this file can remove it." };
    revalidatePath(`/horses/${horseRef}`);
    revalidatePath("/uploads");
    return { ok: true, message: "Removed from this horse. The file is still in your Uploads." };
  } catch { return { ok: false, message: "No signal, or the server didn't answer. Nothing was changed." }; }
}
