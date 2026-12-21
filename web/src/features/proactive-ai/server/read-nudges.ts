import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;
const ONE = 1;

export async function listNudges() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; href: string | null; card_title: string | null }>(
    sb.from("proactive_nudges").select("id, href, card_title").eq("status", "queued").limit(PAGE),
  );
}

export async function readProactiveOptIn() {
  const sb = await supabaseServer();
  const loaded = await loadRows<{ push_on: boolean; sms_on: boolean; status: string }>(
    sb.from("proactive_opt_in").select("push_on, sms_on, status").eq("status", "active").limit(ONE),
  );
  const row = loaded.rows[0];
  return { push_on: Boolean(row?.push_on), sms_on: Boolean(row?.sms_on) };
}

export async function listProactiveGreetings() {
  const sb = await supabaseServer();
  return loadRows<{ id: string; filled_facts: string[]; missing_gaps: string[]; invite_uuids: string[]; status: string }>(
    sb.from("proactive_greetings").select("id, filled_facts, missing_gaps, invite_uuids, status").eq("status", "ready").limit(ONE),
  );
}
