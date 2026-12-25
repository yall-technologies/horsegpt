"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import type { FormState } from "../components/reason-form";
import { adminReason } from "./admin-reason";

const DONE: Record<string, string> = { added: "Marked as added. It comes back if people still can't find it.", not_needed: "Closed. It comes back if people search for it again." };

// Closes the words of a search that found nothing, with what was done about it.
export async function closeEmptySearchAction(_: FormState, f: FormData): Promise<FormState> {
  const found = await adminReason(f);
  if ("error" in found) return found;
  const outcome = String(f.get("action") ?? "");
  const done = DONE[outcome];
  if (!done) return { error: "Reload the page and try again." };
  const sb = await supabaseServer();
  const { error } = await sb.rpc("admin_empty_search_close", {
    p_place: String(f.get("place") ?? ""), p_words: String(f.get("words") ?? ""), p_outcome: outcome, p_reason: found.reason,
  });
  if (error?.message.includes("HG_NOT_OPEN")) return { error: "Someone already closed this one. Reload the page." };
  if (error) return { error: "That didn't save. Try again." };
  revalidatePath("/admin/knowledge");
  return { done };
}
