"use server";
import { supabaseServer } from "@core/supabase/server";
import type { CareState } from "../domain/account-care";
import { PARENT_CHECKS_PATH, parentSays } from "../domain/parent-links";
import { runCare } from "../services/run-care";

/** Our team confirms or refuses one parent. The database checks who is asking and keeps the reason. */
export async function checkParent(_: CareState, f: FormData): Promise<CareState> {
  const yes = f.get("answer") === "yes";
  const connected = f.get("connected") === "yes";
  return runCare((await supabaseServer()).rpc("admin_parent_check", { p_id: String(f.get("id") ?? ""), p_yes: yes, p_reason: String(f.get("reason") ?? "") }),
    PARENT_CHECKS_PATH, connected && yes ? "Left connected." : yes ? "Connected. Both were told." : connected ? "Ended. Both were told." : "Refused. Both were told.", parentSays);
}
