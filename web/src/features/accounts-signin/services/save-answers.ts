import { supabaseServer } from "@core/supabase/server";
import type { Answers } from "../domain/setup-types";
import { isMissing } from "@core/data/safe";
import { FOLLOW_UPS } from "../domain/setup-actions-shared";

const BARE_50 = 50;
export async function saveAnswers(answers: Answers | Record<string, unknown>, skipped: string[], later: string[], wholeChat = false): Promise<boolean> {
  const sb = await supabaseServer();
  const a = answers as Record<string, unknown>;
  const ids = Object.keys(a).filter((id) => !FOLLOW_UPS[id] && a[id] != null && a[id] !== "");
  const skips = [...new Set([...skipped, ...later])].filter((id) => !FOLLOW_UPS[id] && !ids.includes(id));
  const total = Math.min(BARE_50, Math.max(1, ids.length + skips.length));
  try {
    if (wholeChat) {
      const { error } = await sb.rpc("setup_start", { p_estimated_total: total });
      if (error) return false;
    }
    let allSaved = true;
    for (const id of ids) {
      const body: Record<string, unknown> = { value: a[id] };
      for (const [f, [parent, key]] of Object.entries(FOLLOW_UPS)) if (parent === id && a[f] != null && a[f] !== "") body[key] = Array.isArray(a[f]) ? (a[f] as unknown[])[0] : a[f];
      const { data, error } = await sb.rpc("setup_answer", { p_question: id, p_answer: body, p_skip: false, p_estimated_total: total });
      if (error) { if (isMissing(error)) return false; allSaved = false; continue; }
      const status = (Array.isArray(data) ? data[0]?.status : null) as string | null;
      if (status === "capped") allSaved = false;
    }
    for (const id of skips) {
      const { error } = await sb.rpc("setup_answer", { p_question: id, p_skip: true });
      if (error && isMissing(error)) return false;
    }
    if (wholeChat) {
      const { error } = await sb.rpc("setup_finish");
      if (error) return false;
      await sb.rpc("ties_claim_by_email"); // horses they were added to by email before joining now ask for their yes
    }
    return allSaved;
  } catch {
    return false;
  }
}
