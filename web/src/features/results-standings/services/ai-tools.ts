import "server-only";
import { z } from "zod";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { readLiveFlag } from "@core/policy/live-flag";
import { eventHref, historyHref } from "@/components/results/format";
import { allResultsFor } from "@/lib/data/event-pages";
import { findResults } from "@/lib/data/results-read";
import { chanceRows } from "../data/chance-rows";
import { myLists } from "../data/my-lists";
import { resultNumbers } from "../data/numbers";
import { myTimes } from "../domain/chance";
import { lastRuns, percent, ratesOf } from "../domain/form";
import type { RecordLine } from "../domain/lines";
import { seasonOf, seasonRecap } from "../domain/season";
import { chanceHref } from "../domain/show-ref";

type Cite = (label: string, href: string) => number;
type Found = { name: string; lines: RecordLine[]; page: string } | { error: string };
const NAME_MAX = 120;
const NAME = z.string().min(2).max(NAME_MAX);
const SPORT = "Barrel racing";
const NOT_LOADED = { error: "The results didn't load. Say so, and don't guess." };
const NO_PAGE = { error: "This member hasn't claimed their own page yet. Offer /horse?kind=person to find it, or ask which horse or rider." };

async function oneOf(name: string): Promise<Found> {
  const hits = await findResults(name);
  if (!hits.ok) return NOT_LOADED;
  const h = hits.data[0];
  if (!h) return { error: "No horse or rider by that name in our results." };
  const got = await allResultsFor(h.kind, h.src, h.ref);
  return got.ok ? { name: h.name, lines: got.data, page: historyHref(h.kind, h.src, h.ref) } : NOT_LOADED;
}
async function mine(): Promise<Found> {
  const got = await myLists();
  if (got.state === "error") return NOT_LOADED;
  return got.state === "none" ? NO_PAGE : { name: "Your runs", lines: got.lines, page: "/results/season" };
}

/** What the AI can work out from published results beyond one list: form, a member's own season, and a chance of a check. Admin turns these on under AI tools. */
export function resultRecordTools(cite: Cite): ToolSet {
  return {
    result_form: tool({
      description: "Recent form of a horse or rider in our published results: the last runs, how many runs, wins and checks, and what share paid. Use for 'how is <name> running lately' or 'how often does <name> get a check'. Leave name out for the member's own runs.",
      inputSchema: z.object({ name: NAME.optional() }),
      execute: async ({ name }) => {
        const [got, n] = await Promise.all([name ? oneOf(name) : mine(), resultNumbers(["results_form_runs"])]);
        if ("error" in got) return got;
        if (!n) return NOT_LOADED;
        const r = ratesOf(got.lines);
        return { name: got.name, runs: r.runs, wins: r.won, checks: r.paid, share_paid_percent: percent(r.paid, r.runs), money_counted: r.money, only_results_we_hold: true, source: cite(`${got.name}, published results`, got.page),
          last_runs: lastRuns(got.lines, n.results_form_runs).map(({ line: l, place, money }) => ({ date: l.event_date, event: l.event_name, place, time_sec: l.time_sec, score: l.score, money })) };
      },
    }),
    my_season: tool({
      description: "The member's own season from published results on the pages they claimed: runs, wins, checks and money, by horse. Use for 'how is my season going' or 'how much did I win this year'.",
      inputSchema: z.object({ season: z.number().int().optional() }),
      execute: async ({ season }) => {
        const [got, n] = await Promise.all([mine(), resultNumbers(["results_season_month"])]);
        if ("error" in got) return got;
        if (!n) return NOT_LOADED;
        const yearOf = (l: RecordLine) => seasonOf(l.event_date, "rodeo", n.results_season_month);
        const year = season ?? got.lines.map(yearOf).reduce<number | null>((a, y) => (y !== null && (a === null || y > a) ? y : a), null);
        const { horses, ...all } = seasonRecap(got.lines.filter((l) => yearOf(l) === year));
        return { season: year, ...all, horses, only_results_we_hold: true, source: cite("Your season, published results", got.page) };
      },
    }),
    chance_of_check: tool({
      description: "How often a horse's or rider's own barrel racing times would have won a check at past shows at one arena or by one producer. A look back, never a promise and never odds. Leave name out for the member's own runs.",
      inputSchema: z.object({ name: NAME.optional(), arena: NAME.optional(), producer: NAME.optional() }),
      execute: async ({ name, arena, producer }) => {
        const place = arena ?? producer;
        if (!place) return { error: "Ask which arena or producer." };
        if (!(await readLiveFlag("results_chances"))) return { error: "This is switched off right now." };
        const [got, n] = await Promise.all([name ? oneOf(name) : mine(), resultNumbers(["results_past_shows", "results_chance_runs", "results_chance_least"])]);
        if ("error" in got) return got;
        if (!n) return NOT_LOADED;
        const times = myTimes(got.lines, SPORT, n.results_chance_runs);
        if (times.length < n.results_chance_least) return { name: got.name, times_held: times.length, note: "Too few timed runs to say. Don't guess a chance." };
        const at = { what: arena ? "venue" as const : "producer" as const, name: place };
        const past = await chanceRows(at, times, n.results_past_shows);
        if (!past) return NOT_LOADED;
        if (past.all === null) return { error: "We hold no paid barrel race under that arena or producer." };
        return { name: got.name, times_used: times.length, share_that_would_have_paid_percent: percent(past.all, 1), source: cite(`Past shows, ${place}`, chanceHref({ at })),
          shows: past.rows.map(({ show, chance: c }) => ({ show: show.name, date: show.start_date, class_name: c.class_name, times_that_got_a_check: c.windows, hits: c.hits, of: c.of, source: cite(show.name ?? "Past show", eventHref(show.src, show.ref)) })) };
      },
    }),
  };
}
