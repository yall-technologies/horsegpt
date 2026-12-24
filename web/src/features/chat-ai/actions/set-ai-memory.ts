"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { NoteState } from "../domain/ai-notes";

/** Lets the AI use the member's notes, or stops it. The notes stay either way. */
export async function setAiMemory(on: boolean): Promise<NoteState> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("settings_set", { p: { memory_on: on } });
  if (error) return { error: "failed" };
  revalidatePath("/ai/activity");
  return { ok: true };
}
