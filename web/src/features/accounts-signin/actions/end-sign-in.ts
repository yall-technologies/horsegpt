"use server";
import { supabaseServer } from "@core/supabase/server";
import { SECURITY_PATH, type CareState } from "../domain/account-care";
import { runCare } from "../services/run-care";

/** Signs one other device out, or all of them when no device is named. */
export async function endSignIn(_: CareState, f: FormData): Promise<CareState> {
  const id = String(f.get("id") ?? "");
  const sb = await supabaseServer();
  return runCare(sb.rpc("my_sign_ins_end", id ? { p_id: id } : {}), SECURITY_PATH, id ? "That device is signed out." : "Every other device is signed out.", () => "That didn't work. Try again.");
}
