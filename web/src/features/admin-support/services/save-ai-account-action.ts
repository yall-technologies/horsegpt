"use server";
import { revalidatePath } from "next/cache";
import { supabaseServer } from "@core/supabase/server";
import { checkEndpoint } from "@core/net";
import { isOwnHost } from "@core/ai";
import { liveText } from "@core/policy/live";
import type { FormState } from "../components/reason-form";
import { parseAiAccount } from "../domain/parse-ai-account";
import { adminReason } from "./admin-reason";

const NOT_LISTED = "That address isn't in the list of our own computers. Add it in Settings, AI jobs, then save this again.";
const PLACE_FAILED = "Where it runs didn't save. Check the values and try again.";

/** Adds or changes an AI account. The address must be https and resolve only to public hosts (SSRF block);
 *  a key typed here goes straight to Vault and is never shown again. Saving clears the account's cool-down. */
export async function saveAiAccountAction(_: FormState, f: FormData): Promise<FormState> {
  const who = await adminReason(f);
  if ("error" in who) return who;
  const row = parseAiAccount((k) => (f.has(k) ? String(f.get(k)) : null));
  if ("error" in row) return row;
  if (row.runs_on === "own" && !isOwnHost(row.base_url, await liveText("ai_own_hosts"))) return { error: NOT_LISTED };
  const checked = await checkEndpoint(row.base_url);
  if (!checked.ok) return { error: checked.reason };
  const sb = (await supabaseServer()).schema("horsegpt");
  const place = (id: string) => sb.rpc("admin_set_ai_account_place", { p_id: id, p_runs_on: row.runs_on, p_reason: who.reason });
  // Back to cloud is saved before the address and "our own computer" after it, so no moment lets a cloud address count as ours.
  if (row.id && row.runs_on === "cloud" && (await place(row.id)).error) return { error: PLACE_FAILED };
  const saved = await sb.rpc("admin_save_ai_account", {
    p_id: row.id, p_label: row.label, p_base_url: checked.url.toString().replace(/\/+$/, ""), p_share: row.share, p_enabled: row.enabled, p_reason: who.reason,
  });
  if (saved.error) return { error: saved.error.code === "23505" ? "Another account already has that name." : "It didn't save. Check the values and try again." };
  if (row.runs_on === "own" && (await place(saved.data as string)).error) return { error: PLACE_FAILED };
  if (row.key) {
    const k = await sb.rpc("admin_set_ai_account_key", { p_id: saved.data as string, p_key: row.key, p_reason: who.reason });
    if (k.error) return { error: k.error.message.includes("HG_NO_VAULT") ? "The account saved, but the key store isn't on. Turn on Supabase Vault." : "The account saved, but the key didn't. Try the key again." };
  }
  revalidatePath("/admin/ai-accounts");
  return { done: "Saved. Answers use it within seconds; nothing to redeploy." };
}
