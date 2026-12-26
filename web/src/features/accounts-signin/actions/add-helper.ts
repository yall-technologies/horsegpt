"use server";
import { supabaseServer } from "@core/supabase/server";
import { cleanHandle, HELPERS_PATH, type CareState } from "../domain/account-care";
import { runCare } from "../services/run-care";

/** Lets another member run this member's pages. */
export async function addHelper(_: CareState, f: FormData): Promise<CareState> {
  const handle = cleanHandle(String(f.get("handle") ?? ""));
  if (!handle) return { error: "Type their HorseGPT name." };
  const sb = await supabaseServer();
  const { data: person } = await sb.rpc("member_by_handle", { p_handle: handle });
  if (!person) return { error: "No member has that name. It's the last part of their profile link." };
  return runCare(sb.from("delegates").insert({ delegate_id: person, scope: "pages" }), HELPERS_PATH, "Added. They've been told.",
    (m) => /duplicate/i.test(m) ? "They're already a helper." : /not_self/i.test(m) ? "That's you. Pick somebody else." : "They couldn't be added. Try again.");
}
