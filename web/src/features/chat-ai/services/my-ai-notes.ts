import "server-only";
import { loadRows } from "@core/data/safe";
import { getSwitches } from "@core/switches/get-switches";
import { supabaseServer } from "@core/supabase/server";
import type { AiNote } from "../domain/ai-notes";

/** The member's notes for the AI, and whether they (or an admin) let the AI use them. */
export async function myAiNotes() {
  const sb = await supabaseServer();
  const [notes, settings, switches] = await Promise.all([loadRows<AiNote>(sb.rpc("memory_list")), sb.rpc("settings_get"), getSwitches()]);
  const mine = (Array.isArray(settings.data) ? settings.data[0] : settings.data) as { memory_on?: boolean } | null;
  return { notes, on: mine?.memory_on !== false, allowed: switches.memory };
}
