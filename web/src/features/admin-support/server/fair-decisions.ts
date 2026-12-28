// Legal letters, second looks already answered, and the word list. The database checks who may read each one.
import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type LegalLetter = {
  id: string; kind: string; email: string; payload: unknown; status: string; member_no: number | null; late: boolean;
  created_at: string; handled_at: string | null; admin_note: string | null;
};
export type SettledLook = {
  id: string; target_kind: string; target_id: string; reason: string; owner_name: string | null; ask_note: string | null; asked_at: string | null;
  put_back: boolean; staff_note: string | null; decided_by_name: string | null; decided_at: string | null;
};
export type ListedWord = { id: string; words: string; does: "stop" | "flag"; created_at: string };

export async function legalLetters(open: boolean) {
  const sb = await supabaseServer();
  return loadRows<LegalLetter>(sb.rpc("admin_legal_list", { p_open: open }));
}

export async function settledLooks() {
  const sb = await supabaseServer();
  return loadRows<SettledLook>(sb.rpc("admin_second_looks_done"));
}

/** False when it can't be checked, so nobody gets an Owner-only button by accident. */
export async function amOwner(): Promise<boolean> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("is_owner");
  return !error && data === true;
}

export async function wordList() {
  const sb = await supabaseServer();
  return loadRows<ListedWord>(sb.rpc("admin_words"));
}

export async function wordListSwitch() {
  const sb = await supabaseServer();
  return loadRows<{ enabled: boolean }>(sb.from("feature_flags").select("enabled").eq("key", "word_list").limit(1));
}
