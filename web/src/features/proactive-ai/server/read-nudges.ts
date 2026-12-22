import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

const PAGE = 100;
const ONE = 1;

type NudgeRow = { id: string; href: string | null; card_title: string | null };
type GreetingRow = {
  id: string;
  filled_facts: string[];
  missing_gaps: string[];
  invite_uuids: string[];
  status: string;
};

export async function listNudges(): Promise<Loaded<NudgeRow>> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { rows: [], state: "ok" };
  return loadRows<NudgeRow>(
    sb.from("proactive_nudges")
      .select("id, href, card_title")
      .eq("user_id", user.id)
      .eq("status", "queued")
      .limit(PAGE),
  );
}

export async function readProactiveOptIn() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { push_on: false, sms_on: false, state: "ok" as const };
  const loaded = await loadRows<{ push_on: boolean; sms_on: boolean; status: string }>(
    sb.from("proactive_opt_in")
      .select("push_on, sms_on, status")
      .eq("user_id", user.id)
      .eq("status", "active")
      .limit(ONE),
  );
  const row = loaded.rows[0];
  return { push_on: Boolean(row?.push_on), sms_on: Boolean(row?.sms_on), state: loaded.state };
}

export async function listProactiveGreetings(): Promise<Loaded<GreetingRow>> {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { rows: [], state: "ok" };
  return loadRows<GreetingRow>(
    sb.from("proactive_greetings")
      .select("id, filled_facts, missing_gaps, invite_uuids, status")
      .eq("user_id", user.id)
      .eq("status", "ready")
      .order("created_at", { ascending: false })
      .limit(ONE),
  );
}
