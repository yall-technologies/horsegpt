"use server";
import { supabaseServer } from "@core/supabase/server";
import type { CareState } from "../domain/account-care";
import { PARENT_PATH, parentSays } from "../domain/parent-links";
import { runCare } from "../services/run-care";

/** A linked parent stops, or allows, new follows to and from their teen. */
export async function setFollowLock(_: CareState, f: FormData): Promise<CareState> {
  const on = f.get("on") === "yes";
  return runCare((await supabaseServer()).rpc("guardian_follow_lock", { p_teen: String(f.get("teen") ?? ""), p_on: on }), PARENT_PATH, on ? "New follows are stopped." : "Your stop is off.", parentSays);
}
