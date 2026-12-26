import "server-only";
import type { Kind, Src } from "@/lib/data/results-read";
import { historyHref } from "@/components/results/format";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseService } from "@core/supabase/service";
import { latestKeys } from "../data/member-forms";
import { resultNumbers } from "../data/numbers";

/** The timed job's part for results: looks at the follows that waited longest and tells each member once about a new run. Off with its switch. */
export async function tellFollowers(): Promise<{ looked: number; told: number }> {
  const out = { looked: 0, told: 0 };
  const svc = supabaseService();
  const n = svc && (await readLiveFlag("results_follow_alerts")) ? await resultNumbers(["results_follow_batch"]) : null;
  if (!svc || !n) return out;
  const due = await svc.rpc("svc_result_follow_due", { p_limit: n.results_follow_batch });
  if (due.error) { console.error("follows due", due.error.message); return out; }
  for (const t of (due.data ?? []) as { kind: Kind; src: Src; ref: string }[]) {
    const keys = await latestKeys(t);
    if (!keys) continue; // the results didn't answer: the same name is first next time
    const told = await svc.rpc("svc_result_follow_tell", { p_kind: t.kind, p_src: t.src, p_ref: t.ref, p_keys: keys, p_link: historyHref(t.kind, t.src, t.ref) });
    if (told.error) { console.error("tell followers", told.error.message); continue; }
    out.looked += 1;
    out.told += Number(told.data) || 0;
  }
  return out;
}
