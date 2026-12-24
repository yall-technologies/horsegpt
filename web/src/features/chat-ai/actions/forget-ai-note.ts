"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { NoteState } from "../domain/ai-notes";

/** The member takes one of their own notes back: the AI stops using it at once. */
export async function forgetAiNote(id: string): Promise<NoteState> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("memory_delete", { p_id: id });
  if (error) return { error: "failed" };
  revalidatePath("/ai/activity");
  return { ok: true };
}
