import "server-only";
import { webSearch } from "@core/ai";
import { must, type Svc } from "../data/service";
import { keepFinds } from "./keep-finds";

type Searched = { words: string; found: number; problem: string | null };
const PROBLEM_MAX = 300;

/** The background finder: the next searches in line, one at a time. Admin sets the searches and how many run. */
export async function searchFinds(svc: Svc): Promise<Searched[]> {
  const out: Searched[] = [];
  for (const { words } of await must<{ words: string }[]>(svc.rpc("event_find_searches_next"))) {
    const r: Searched = { words, found: 0, problem: null };
    try {
      r.found = await keepFinds((await webSearch(words, { recency: "month" })).hits, "job");
    } catch (e) {
      r.problem = (e instanceof Error ? e.message : String(e)).slice(0, PROBLEM_MAX);
    }
    // Its turn is used up even when it failed, so one bad search never blocks the rest.
    await must(svc.rpc("event_find_searched", { p_words: words, p_found: r.found }));
    out.push(r);
  }
  return out;
}
