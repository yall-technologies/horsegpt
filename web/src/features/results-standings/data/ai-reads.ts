import "server-only";
import { resultsRules } from "./rules";
import { eventPlacings, findEvents, findResults, incentivePayouts, resultsFor, sireProgeny, standings } from "./published-read";
import { chanceOfPlacing, chanceWords } from "../domain/chances";
import { track } from "./telemetry";

// What StatBook offers the one AI connector (W27). Each read is behind its own Admin switch (ai_tool_*) and a source
// an admin switched off never reaches the AI. Chat AI builds its tools on these in the join-up batch (it keeps the
// tool wording; StatBook keeps the data and the rules).
const gate = async (key: string) => (await resultsRules()).on(key);
const off = { ok: false as const, offline: false, error: "This results tool is switched off." };

const reads = {
  search: async (q: string) => ((await gate("ai_tool_search_published_results")) ? findResults(q) : off),
  history: async (...a: Parameters<typeof resultsFor>) => {
    const rules = await resultsRules();
    if (!rules.on("ai_tool_search_published_results")) return off;
    if (!rules.sourceLive(a[1])) return off;
    return resultsFor(...a);
  },
  standings: async (board: string, season: number) => ((await gate("ai_tool_standings")) ? standings(board, season) : off),
  pastEvents: async (o: Parameters<typeof findEvents>[0]) => ((await gate("ai_tool_find_past_events")) ? findEvents(o) : off),
  placings: async (...a: Parameters<typeof eventPlacings>) => ((await gate("ai_tool_event_placings")) ? eventPlacings(...a) : off),
  progeny: async (sire: string) => ((await gate("ai_tool_sire_progeny")) ? sireProgeny(sire) : off),
  payouts: async (horse: string, sire?: string) => ((await gate("ai_tool_sales_and_payouts")) ? incentivePayouts(horse, sire) : off),
  chances: async (myTimes: number[], fieldTimes: number[], places: number) => {
    const rules = await resultsRules();
    if (!rules.on("ai_tool_chances_of_placing")) return off;
    track("chances_views");
    const c = chanceOfPlacing(myTimes, fieldTimes, places, rules.setting("results_chances_min_runs") ?? Number.POSITIVE_INFINITY);
    return { ok: true as const, data: { chance: c, words: chanceWords(c) } };
  },
};

// Every AI read is counted as a tool call, by read and outcome ("search:ok", "standings:error").
type Read = (...a: never[]) => Promise<{ ok: boolean }>;
const counted = <T extends Record<string, Read>>(o: T): T =>
  Object.fromEntries(Object.entries(o).map(([k, f]) => [k, async (...a: never[]) => {
    const r = await f(...a);
    track("ai_tool_calls", `${k}:${r.ok ? "ok" : "error"}`);
    return r;
  }])) as T;

export const aiResults = counted(reads);
