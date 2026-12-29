"use server";
import { supabaseServer } from "@core/supabase/server";
import { cleanHandle, type CareState } from "../domain/account-care";
import { MY_PARENT_PATH, parentSays } from "../domain/parent-links";
import { runCare } from "../services/run-care";

/** A teen asks an adult member to connect as their parent. */
export async function askParent(_: CareState, f: FormData): Promise<CareState> {
  const handle = cleanHandle(String(f.get("handle") ?? ""));
  if (!handle) return { error: "Type their HorseGPT name." };
  return runCare((await supabaseServer()).rpc("parent_ask", { p_handle: handle, p_guardian: f.get("who") === "guardian" }), MY_PARENT_PATH, "Asked. They've been told.",
    (m) => /HG_NOT_FOUND/.test(m) ? "No adult member has that name. It's the last part of their profile link." : parentSays(m));
}
