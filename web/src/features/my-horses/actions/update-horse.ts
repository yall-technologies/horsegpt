"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getMe } from "@core/supabase/server";
import { saveHorseFields } from "../services/horse-save";

export type EditState = { error?: string; saved?: boolean };

export async function updateHorse(_: EditState, form: FormData): Promise<EditState> {
  const me = await getMe();
  if (!me) return { error: "Sign in again." };
  const error = await saveHorseFields(me, form);
  if (error) return { error };
  revalidatePath("/horses", "layout");
  // 2.101: on a phone the "Saved" line sat at the top of the form, under the keyboard, so a good save looked like nothing
  // happened. Go back to the horse and say so there, where the new values show.
  const back = String(form.get("back") ?? "");
  if (/^\/horses\/[^?#]+(\?[^#]*)?$/.test(back) && !back.includes("..")) {
    const [path, qs = ""] = back.split("?");
    const q = new URLSearchParams(qs); q.set("msg", "edited");
    redirect(`${path}?${q.toString()}`);
  }
  return { saved: true };
}
