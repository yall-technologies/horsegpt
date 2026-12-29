import "server-only";
import { z } from "zod";
import { tool, type ToolSet } from "@core/ai/sdk-types";
import { getTz } from "@core/config/tz";
import { addDays, timeIn, todayIn, ymdIn } from "@/lib/care-dates";
import { AI_DAYS, AI_FORM, AI_RACES, HORSE_MAX, PERCENT, TRACK_MAX, TRACK_MIN } from "../config/limits";
import { lockMinutes } from "../data/numbers";
import { myScores, mySettings } from "../data/me";
import { myPastPicks } from "../data/past-picks";
import { raceOn } from "../data/race-on";
import { formOf, listRaces, oneRace, racesByIds, runnersOf } from "../data/races";
import { runnerNames } from "../data/runner-names";
import { totalsOf } from "../domain/game";
import { hitsOf } from "../domain/hits";
import { PHASES, coversResults, mayBeThisRace, phaseOf, raceFacts, raceName, runnerLabel, type Race } from "../domain/race";

type Cite = (label: string, href: string) => number;
const NOT_LOADED = { error: "Race picks didn't load. Say so, and don't guess." };
const SWITCHED_OFF = { error: "Race picks is switched off right now. Say so. What the member saved is kept." };
const NEVER = "Picks are for fun and points. Never give odds, a chance of winning or betting advice.";
const HIDDEN = "This member keeps results hidden until they ask. Say results are in, and offer to tell them.";
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const SHOW = z.boolean().optional().describe("True only when the member asked to hear the results");

/** What the AI can read about race picks: the races, one race from saved records, and the member's own picks. Admin turns these on under AI tools. */
export function racePickTools(cite: Cite): ToolSet {
  const told = (r: Race, lock: number, tz: string) => ({
    id: r.id, race: raceName(r), date: r.starts_at ? ymdIn(r.starts_at, tz) : r.race_date, [r.source === "show" ? "picks_close" : "post_time"]: r.starts_at ? timeIn(r.starts_at, tz) : null, facts: raceFacts(r) || null,
    picks: PHASES[phaseOf(r, lock, Date.now())].label, source: cite(`${raceName(r)}, race picks`, `/race-picks/${r.id}`),
  });
  return {
    race_list: tool({
      description: `Races and show classes members can pick in on HorseGPT, by day and track. Use for 'what races can I pick today' or 'any races at <track>'. ${NEVER}`,
      inputSchema: z.object({ from: DATE.optional(), to: DATE.optional(), track: z.string().min(TRACK_MIN).max(TRACK_MAX).optional() }),
      execute: async ({ from, to, track }) => {
        if (!(await raceOn())) return SWITCHED_OFF;
        const [tz, lock] = await Promise.all([getTz(), lockMinutes()]);
        const first = from ?? todayIn(tz), last = to ?? (from ? from : addDays(first, AI_DAYS));
        const got = await listRaces({ from: first, to: last, today: todayIn(tz), track });
        if (got.state !== "ok") return NOT_LOADED;
        return { from: first, to: last, found: got.rows.length, races: got.rows.slice(0, AI_RACES).map((r) => told(r, lock, tz)), only_races_added_on_horsegpt: true };
      },
    }),
    race_look: tool({
      description: `One race: every horse in it, who rides and trains it, and its past results on HorseGPT. Take the id from race_list. Use for 'tell me about this race' or 'how have these horses been running'. ${NEVER}`,
      inputSchema: z.object({ id: z.string().uuid(), horse: z.string().max(HORSE_MAX).optional(), show_results: SHOW }),
      execute: async ({ id, horse, show_results }) => {
        if (!(await raceOn())) return SWITCHED_OFF;
        const { state, race } = await oneRace(id);
        if (state !== "ok" && state !== "none") return NOT_LOADED;
        if (!race) return { error: "No race by that id. Use race_list first." };
        const [tz, lock, field, form, settings] = await Promise.all([getTz(), lockMinutes(), runnersOf(id), formOf(id), mySettings()]);
        if (field.state !== "ok") return NOT_LOADED;
        const official = race.status === "official", hidden = coversResults(settings.hide_results && !show_results, race, field.rows, form.rows);
        const want = horse?.trim().toLowerCase();
        const rows = field.rows.filter((e) => !want || e.horse_name.toLowerCase().includes(want));
        return {
          ...told(race, lock, tz), horses_in_race: field.rows.length, results: hidden ? HIDDEN : official ? "official" : "not in yet",
          horses: rows.slice(0, AI_RACES).map((e) => ({
            horse: runnerLabel(race, e), jockey: e.jockey, trainer: e.trainer, scratched: e.scratched, finish: hidden ? null : e.finish_pos,
            past: form.state === "error" ? "Didn't load. Say so, and don't guess." : form.rows.filter((f) => f.entry_id === e.id && (!hidden || !mayBeThisRace(race, f))).slice(0, AI_FORM)
              .map((f) => ({ event: f.event_name, class_name: f.class_name, date: f.event_date, place: f.place, time: f.time_text })),
          })),
        };
      },
    }),
    my_race_picks: tool({
      description: `The member's own race picks: points, winners and what they picked lately. Use for 'how are my race picks doing' or 'did my horse win'. ${NEVER}`,
      inputSchema: z.object({ show_results: SHOW }),
      execute: async ({ show_results }) => {
        if (!(await raceOn())) return SWITCHED_OFF;
        const [scores, settings, tz] = await Promise.all([myScores(), mySettings(), getTz()]);
        if (scores.state !== "ok") return NOT_LOADED;
        const source = cite("My game, race picks", "/race-picks/me");
        if (settings.hide_results && !show_results) return { races_with_results: scores.rows.length, results: HIDDEN, source };
        const late = scores.rows.slice(0, AI_FORM), picks = await myPastPicks(late.map((s) => s.card_id));
        if (picks.state !== "ok") return NOT_LOADED;
        const mine = new Map(picks.rows.map((p) => [p.card_id, p]));
        const [races, { names, state }] = await Promise.all([racesByIds(late.map((s) => s.card_id)), runnerNames(late.flatMap((s) => [mine.get(s.card_id)?.win_entry ?? null]))]);
        if (races.state !== "ok" || state !== "ok") return NOT_LOADED;
        const t = totalsOf(scores.rows);
        return {
          points: t.points, races: t.races, winners: t.winners, winners_percent: t.picks ? Math.round((t.winners / t.picks) * PERCENT) : null, races_waiting_for_confirmation: t.held, source,
          lately: late.flatMap((s) => {
            const race = races.rows.find((r) => r.id === s.card_id), p = mine.get(s.card_id);
            const won = p?.finish ? hitsOf({ win: p.win_entry, place: null, show: null, exactaFirst: null, exactaSecond: null }, p.finish).win : null;
            return race ? [{ race: raceName(race), date: race.starts_at ? ymdIn(race.starts_at, tz) : race.race_date, picked_to_win: names.get(p?.win_entry ?? "") ?? null, won, points: s.points, source: cite(`${raceName(race)}, race picks`, `/race-picks/${race.id}`) }] : [];
          }),
        };
      },
    }),
  };
}
