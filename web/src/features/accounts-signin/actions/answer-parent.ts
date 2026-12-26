"use server";
import { supabaseServer } from "@core/supabase/server";
import type { CareState } from "../domain/account-care";
import { PARENT_PATH, parentSays } from "../domain/parent-links";
import { runCare } from "../services/run-care";

/** An adult says yes or no to a teen who asked. A yes needs the box ticked. */
export async function answerParent(_: CareState, f: FormData): Promise<CareState> {
  const yes = f.get("answer") === "yes";
  if (yes && f.get("sure") !== "on") return { error: "Tick the box to say you're their parent or guardian." };
  return runCare((await supabaseServer()).rpc("parent_answer", { p_id: String(f.get("id") ?? ""), p_yes: yes }), PARENT_PATH, yes ? "Thank you. We've saved your yes." : "Turned down.", parentSays);
}
