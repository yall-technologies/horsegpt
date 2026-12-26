import "server-only";
import { readLiveFlag } from "@core/policy/live-flag";
import { supabaseService } from "@core/supabase/service";
import { newsByTell } from "../data/follow-news";
import { TELL, type Tell } from "../domain/news";
import { followHref, type FollowTarget } from "../domain/follow";
import { resultNumbers } from "../data/numbers";

/** The timed job's part for results: looks at the follows that waited longest and tells each member once about a new run. Off with its switch. */
export async function tellFollowers(): Promise<{ looked: number; told: number }> {
  const out = { looked: 0, told: 0 };
  const svc = supabaseService();
  const n = svc && (await readLiveFlag("results_follow_alerts")) ? await resultNumbers(["results_follow_batch"]) : null;
  if (!svc || !n) return out;
  const due = await svc.rpc("svc_result_follow_due", { p_limit: n.results_follow_batch });
  if (due.error) { console.error("follows due", due.error.message); return out; }
  for (const t of (due.data ?? []) as FollowTarget[]) {
    const got = await newsByTell(t, Object.keys(TELL) as Tell[]);
    if (!got) continue; // the results didn't answer: the same name is first next time
    for (const [tell, news] of got.by) {
      const told = await svc.rpc("svc_result_follow_tell_some", { p_kind: t.kind, p_src: t.src, p_ref: t.ref, p_tell: tell, p_news: news, p_keys: got.all, p_link: followHref(t) });
      if (told.error) { console.error("tell followers", told.error.message); continue; }
      out.told += Number(told.data) || 0;
    }
    out.looked += 1;
  }
  return out;
}
