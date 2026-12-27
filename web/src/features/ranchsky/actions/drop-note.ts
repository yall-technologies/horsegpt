"use server";
import { revalidatePath } from "next/cache";
import { text, type FormResult } from "@features/travel-hauling/server";
import { dropGroundNote } from "../data/ground-notes";

export async function dropNoteAction(_: FormResult, f: FormData): Promise<FormResult> {
  const r = await dropGroundNote(text(f, "note"));
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/weather");
  return { ok: true, message: "Note deleted." };
}
