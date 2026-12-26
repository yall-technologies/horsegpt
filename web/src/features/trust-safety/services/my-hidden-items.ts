import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

/** Things of the signed-in member that staff hid after a report, newest first. */
export type HiddenItem = { id: string; target_kind: string; target_id: string; reason: string; status: "hidden" | "asked" | "restored" | "kept"; hidden_at: string; ask_note: string | null; asked_at: string | null; due_at: string | null; decided_at: string | null };
export async function myHiddenItems() {
  return loadRows<HiddenItem>((await supabaseServer()).rpc("my_hidden_items"));
}
