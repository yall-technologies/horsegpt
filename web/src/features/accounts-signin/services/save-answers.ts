import { supabaseServer } from "@core/supabase/server";
import type { Answers } from "../domain/setup-types";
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
    const items = [
      ...ids.map((id) => {
        const body: Record<string, unknown> = { value: a[id] };
        for (const [f, [parent, key]] of Object.entries(FOLLOW_UPS)) if (parent === id && a[f] != null && a[f] !== "") body[key] = Array.isArray(a[f]) ? (a[f] as unknown[])[0] : a[f];
        return { question: id, answer: body, skip: false };
      }),
      ...skips.map((id) => ({ question: id, skip: true })),
    ];
    let allSaved = true;
    if (items.length) {
      const { data, error } = await sb.rpc("setup_answers_batch", { p_answers: items, p_estimated_total: total });
      if (error) return false;
      const result = data && typeof data === "object" ? data as { all_saved?: boolean; missing?: boolean } : null;
      if (result?.missing) return false;
      allSaved = result?.all_saved !== false;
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
