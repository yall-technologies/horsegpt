import { dayStreak, totalsOf, winnerStreak, type ScoreRow } from "../domain/game";
import { raceNumbers, raceText } from "../data/numbers";
import { BadgesList } from "./badges-list";
import { MyLevel } from "./my-level";
import { MyNumbers } from "./my-numbers";
import { MyStreaks } from "./my-streaks";

/** Numbers, level, streaks and badges, all from my scored races. */
export async function MyResults({ scores, days, today }: { scores: ScoreRow[]; days: string[]; today: string }) {
  const [rules, levels, badges] = await Promise.all([raceNumbers(["race_saver_days", "race_savers_max"]), raceText("race_levels"), raceText("race_badges")]);
  const saver = rules ? { every: rules.race_saver_days, most: rules.race_savers_max } : null;
  const totals = totalsOf(scores);
  const best = saver ? dayStreak(days, today, saver.every, saver.most).best : 0;
  return (
    <>
      <MyNumbers totals={totals} />
      <MyLevel rules={levels} points={totals.points} />
      <MyStreaks scores={scores} days={days} today={today} saver={saver} />
      <BadgesList rules={badges} have={{ picks: totals.races, winners: totals.winners, exactas: totals.exactas, surprises: totals.surprises, streak: winnerStreak(scores).best, days: best }} />
    </>
  );
}
