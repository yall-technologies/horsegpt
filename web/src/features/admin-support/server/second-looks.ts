import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

// Members who ask for a second look at something staff hid (migration 20261224219100).
export type SecondLook = {
  id: string; report_id: string; target_kind: string; target_id: string; reason: string; staff_note: string | null;
  owner_name: string; ask_note: string | null; asked_at: string; due_at: string; late: boolean;
};
export async function secondLooks() {
  return loadRows<SecondLook>((await supabaseServer()).rpc("admin_second_looks"));
}

export async function decideSecondLook(id: string, action: "restore" | "keep", note: string): Promise<string | null> {
  const { error } = await (await supabaseServer()).rpc("admin_second_look_decide", { p_id: id, p_action: action, p_note: note });
  if (!error) return null;
  return error.message.includes("HG_NOT_OPEN") ? "Another admin already decided this." : "That didn't save. Nothing changed. Try again.";
}
