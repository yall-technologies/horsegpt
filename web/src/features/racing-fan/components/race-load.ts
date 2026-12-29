import "server-only";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { raceBoard } from "../data/boards";
import { myScore } from "../data/my-score";
import { mySettings } from "../data/me";
import { raceNumbers } from "../data/numbers";
import { confirmsOf, formOf, myBest, picksOf, runnersOf, sharesOf, showStreams } from "../data/races";
import type { Race } from "../domain/race";

const NUMBERS = ["race_points_win", "race_points_place", "race_points_show", "race_points_exacta", "race_points_longshot", "race_longshot_share", "race_longshot_least", "race_best_times", "race_lock_minutes"] as const;

/** Everything one race page reads, side by side. */
export async function raceLoad(race: Race) {
  const id = race.id;
  const [me, tz, runners, picks, form, shares, confirms, streams, best, settings, score, board, numbers, lineOn, bestOn, votesOn] = await Promise.all([
    getMe(), getTz(), runnersOf(id), picksOf(id), formOf(id), sharesOf(id), confirmsOf(id), showStreams(race), myBest(id), mySettings(), myScore(id),
    raceBoard({ from: race.race_date, to: race.race_date, card: id }), raceNumbers(NUMBERS),
    readLiveFlag("race_morning_line"), readLiveFlag("race_best_pick"), readLiveFlag("race_votes"),
  ]);
  return { me, tz, runners, picks, form, shares, confirms, streams, best, settings, score, board, numbers, lineOn, bestOn, votesOn, now: new Date().getTime() };
}
