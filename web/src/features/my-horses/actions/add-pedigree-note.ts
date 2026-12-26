"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { TEXT } from "../config/limits";
import { ownRef } from "@/lib/horse-ref";

export type NoteState = { ok: boolean; message: string } | null;

export async function addPedigreeNote(_: NoteState, form: FormData): Promise<NoteState> {
  const ref = String(form.get("ref") ?? "").slice(0, TEXT.number);
  const body = String(form.get("body") ?? "").trim().slice(0, TEXT.note);
  if (!ref || !body) return { ok: false, message: "Type the note first." };
  const own = ownRef(ref);
  const sb = await supabaseServer();
  const { error } = await sb.from("pedigree_notes").insert({ ...(own ? { animal_id: own } : { registry_horse_id: ref }), body, visibility: form.get("shared") ? "members" : "private" });
  if (error) return { ok: false, message: "The note didn't save. Check your signal and try again." };
  revalidatePath("/horses", "layout");
  return { ok: true, message: "Your note is on the pedigree." };
}
