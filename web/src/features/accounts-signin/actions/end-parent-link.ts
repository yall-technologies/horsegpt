"use server";
import { supabaseServer } from "@core/supabase/server";
import type { CareState } from "../domain/account-care";
import { MY_PARENT_PATH, PARENT_PATH, parentSays } from "../domain/parent-links";
import { runCare } from "../services/run-care";

/** A teen takes back an ask, or an adult steps away. */
export async function endParentLink(_: CareState, f: FormData): Promise<CareState> {
  return runCare((await supabaseServer()).rpc("parent_link_end", { p_id: String(f.get("id") ?? "") }), f.get("side") === "parent" ? PARENT_PATH : MY_PARENT_PATH, "Taken off.", parentSays);
}
