import "server-only";
import { z } from "zod";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { BRIEF_SHOWN } from "../config/limits";
import { newsOf } from "../data/follow-news";
import { myGoals } from "../data/goals";
import { myFollows } from "../data/members";
import { myLists } from "../data/my-lists";
import { resultNumbers } from "../data/numbers";
import { GOAL_KIND, doneOf, shareOf } from "../domain/goals";
import { briefOf, newsFor } from "../domain/news";
import { seasonOf, seasonRecap } from "../domain/season";

type Cite = (label: string, href: string) => number;
const NOT_LOADED = { error: "The results didn't load. Say so, and don't guess." };
const OFF = { error: "This is switched off right now." };

/** What the AI can say about a member's own follows and goals. Admin turns these on under AI tools. */
export function resultFollowTools(cite: Cite): ToolSet {
  return {
    followed_news: tool({
      description: "What is new with the horses, riders, shows, arenas, producers, sires and standings this member follows in the results. Use for 'what did I miss', 'anything new with who I follow' or a daily brief.",
      inputSchema: z.object({}),
      execute: async () => {
        const [mine, n, tz] = await Promise.all([myFollows(), resultNumbers(["results_brief_days"]), getTz()]);
        if (!mine || !n) return NOT_LOADED;
        if (!mine.length) return { follows: 0, note: "They follow nothing yet. Offer /results/find to pick a horse or rider." };
        const got = await Promise.all(mine.map(async (f) => ({ name: f.name, quiet: f.quiet, news: newsFor((await newsOf(f)) ?? [], f.tell) })));
        const today = todayIn(tz);
        const lines = briefOf(got, addDays(today, -n.results_brief_days), today, BRIEF_SHOWN);
        return { follows: mine.length, days: n.results_brief_days, hidden_on_request: mine.filter((f) => f.quiet).map((f) => f.name), source: cite("Results you follow", "/results/following"),
          news: lines.map((l) => ({ name: l.name, what: l.words, on: l.on, source: cite(l.name, l.href) })) };
      },
    }),
    my_goals: tool({
      description: "The member's own goals for a season and how far along each is, from published results on the pages they claimed. Use for 'how close am I to my goal'.",
      inputSchema: z.object({ season: z.number().int().optional() }),
      execute: async ({ season }) => {
        if (!(await readLiveFlag("results_goals"))) return OFF;
        const [mine, n, tz] = await Promise.all([myLists(), resultNumbers(["results_season_month"]), getTz()]);
        if (mine.state === "error" || !n) return NOT_LOADED;
        const at = (day: string | null) => seasonOf(day, "rodeo", n.results_season_month);
        const year = season ?? at(todayIn(tz))!;
        const goals = await myGoals(year, "rodeo");
        if (!goals) return NOT_LOADED;
        const recap = seasonRecap(mine.lines.filter((l) => at(l.event_date) === year));
        return { season: year, only_results_we_hold: true, source: cite("My season", "/results/season"), page_claimed: mine.state === "ok",
          goals: goals.map((g) => ({ goal: GOAL_KIND[g.kind], target: g.target, so_far: doneOf(g.kind, recap), percent: shareOf(doneOf(g.kind, recap), g.target) })) };
      },
    }),
  };
}
