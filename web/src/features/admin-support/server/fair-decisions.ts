// Legal letters, second looks at hidden things, and the word list. The database checks who may read each one.
import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

export type LegalLetter = {
  id: string; kind: string; email: string; payload: unknown; status: string; member_no: number | null; late: boolean;
  created_at: string; handled_at: string | null; admin_note: string | null;
};
export type SecondLook = {
  id: string; report_id: string; target_kind: string; target_label: string | null; target_href: string | null; member_name: string | null;
  reason: string; hidden_by_me: boolean | null; hidden_by_name: string | null; hidden_note: string | null; body: string;
  status: "open" | "put_back" | "kept"; answer: string | null; created_at: string; decided_at: string | null;
};
export type HiddenItem = {
  report_id: string; target_kind: string; label: string | null; reason: string; hidden_at: string | null; can_ask: boolean;
  look_status: "open" | "put_back" | "kept" | null; look_answer: string | null;
};
export type ListedWord = { id: string; words: string; does: "stop" | "flag"; created_at: string };

export async function legalLetters(open: boolean) {
  const sb = await supabaseServer();
  return loadRows<LegalLetter>(sb.rpc("admin_legal_list", { p_open: open }));
}

export async function secondLooks(open: boolean) {
  const sb = await supabaseServer();
  return loadRows<SecondLook>(sb.rpc("admin_second_looks", { p_open: open }));
}

/** False when it can't be checked, so nobody gets an Owner-only button by accident. */
export async function amOwner(): Promise<boolean> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("is_owner");
  return !error && data === true;
}

export async function myHiddenItems() {
  const sb = await supabaseServer();
  return loadRows<HiddenItem>(sb.rpc("my_hidden_items"));
}

export async function wordList() {
  const sb = await supabaseServer();
  return loadRows<ListedWord>(sb.rpc("admin_words"));
}

export async function wordListSwitch() {
  const sb = await supabaseServer();
  return loadRows<{ enabled: boolean }>(sb.from("feature_flags").select("enabled").eq("key", "word_list").limit(1));
}
