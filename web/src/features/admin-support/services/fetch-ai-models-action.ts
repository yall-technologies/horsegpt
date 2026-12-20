"use server";
import { isAdminNow } from "../server/admin";
import { supabaseService } from "@core/supabase/service";
import { listAccountModels, type ModelList } from "@core/ai";

/** Admin "Fetch models": the account's live model list (SSRF-checked, no redirects). The key never leaves the server. */
export async function fetchAiModelsAction(account: string, baseUrl: string): Promise<ModelList> {
  if (!(await isAdminNow())) return { ok: false, reason: "Only an admin can do that. Sign in again." };
  const svc = supabaseService();
  if (!svc) return { ok: false, reason: "The server key isn't set." };
  const { data: key } = await svc.rpc("ai_account_secret", { p_account: account });
  if (typeof key !== "string" || !key) return { ok: false, reason: "Save this account's key first." };
  return listAccountModels(baseUrl, key);
}
