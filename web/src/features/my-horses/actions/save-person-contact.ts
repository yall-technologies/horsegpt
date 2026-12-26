"use server";
import { revalidatePath } from "next/cache";
import { ownRef } from "@/lib/horse-ref";
import { supabaseServer } from "@core/supabase/server";
import type { StoryState } from "../domain/milestone";
import { readContact } from "../domain/person-contact";

export async function savePersonContact(_: StoryState, form: FormData): Promise<StoryState> {
  const tie = String(form.get("tie") ?? "");
  const read = readContact(form);
  if (!read.ok) return read;
  if (!ownRef(tie)) return { ok: false, message: "That person isn't on this horse any more." };
  const { error } = await (await supabaseServer()).rpc("horse_person_contact_save", { p_tie: tie, p_phone: read.phone, p_email: read.email });
  if (error) return { ok: false, message: error.message.includes("Only owners") ? "Only this horse's owners and editors can change that." : "It didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Saved." };
}
