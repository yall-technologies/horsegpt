import "server-only";
import { isMissing, loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { MemberLookData } from "../domain/member-look-words";

// Looking at a member's account with their yes. Opening a look writes a line in the log, in the database.
const PAST_LOOKS = 50;

/** How long a look lasts, from Rules & Settings. Null when it can't be read: no look starts on a guess. */
export async function lookMinutes(): Promise<number | null> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("system_settings").select("value").eq("key", "view_as_minutes").maybeSingle();
  return !error && typeof data?.value === "number" ? data.value : null;
}

export type OpenLook = { state: "ok"; look: MemberLookData } | { state: "over" | "gone" | "minor" | "missing" | "error" };

export async function openLook(session: string): Promise<OpenLook> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("admin_member_look", { p_session: session });
  if (!error) return data ? { state: "ok", look: data as MemberLookData } : { state: "gone" };
  if (error.message.includes("HG_ENDED")) return { state: "over" };
  if (error.message.includes("HG_NOT_FOUND")) return { state: "gone" };
  if (error.message.includes("HG_MINOR")) return { state: "minor" };
  return { state: isMissing(error) ? "missing" : "error" };
}

export type LookRow = { id: string; admin_name: string | null; member_name: string | null; member_no: number | null; consent_note: string;
  started_at: string; expires_at: string; ended_at: string | null; open_mine: boolean };
export async function listLooks() {
  const sb = await supabaseServer();
  return loadRows<LookRow>(sb.rpc("admin_looks", { p_limit: PAST_LOOKS }));
}
