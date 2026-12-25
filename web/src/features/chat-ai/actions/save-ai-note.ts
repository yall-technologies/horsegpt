"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { NOTE_MAX, type NoteState } from "../domain/ai-notes";

/** Adds a note for the AI, or changes one of the member's own. */
export async function saveAiNote(id: string | null, body: string): Promise<NoteState> {
  const text = body.trim().slice(0, NOTE_MAX);
  if (!text) return { error: "empty" };
  const sb = await supabaseServer();
  const { error } = id ? await sb.rpc("memory_update", { p_id: id, p_body: text }) : await sb.rpc("memory_add", { p_body: text });
  if (error?.message.includes("HG_MEMORY_FULL")) return { error: "full" };
  if (error?.message.includes("HG_MEMORY_OFF")) return { error: "off" };
  if (error) return { error: "failed" };
  revalidatePath("/ai/activity");
  return { ok: true };
}
