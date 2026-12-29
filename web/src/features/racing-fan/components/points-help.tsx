import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { raceNumbers } from "../data/numbers";

const KEYS = ["race_points_win", "race_points_place", "race_points_show", "race_points_exacta", "race_points_longshot", "race_longshot_share", "race_longshot_least", "race_best_times"] as const;

const pts = (n: number) => `${n} ${n === 1 ? "point" : "points"}`;
const times = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;

/** The rules of the points, with the numbers as they are set today, and the way to the racing words. */
export async function PointsHelp() {
  const [n, best] = await Promise.all([raceNumbers(KEYS), readLiveFlag("race_best_pick")]);
  return (
    <div className="grid gap-2">
      {n && (
        <details className="rounded-[16px] border border-line bg-card px-4">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">How points work</summary>
          <ul className="grid gap-2 pb-4">
            <li>Winner: {pts(n.race_points_win)} when your horse finishes first.</li>
            <li>First or second: {pts(n.race_points_place)} when your horse finishes first or second.</li>
            <li>Top three: {pts(n.race_points_show)} when your horse finishes in the top three.</li>
            <li>First and second in order: {pts(n.race_points_exacta)} when you name both, the right way round.</li>
            <li>Surprise winner: {n.race_points_longshot} more {n.race_points_longshot === 1 ? "point" : "points"} when your winner was picked by {n.race_longshot_share}% of members or fewer. The race needs at least {n.race_longshot_least} winner picks.</li>
            {best && <li>Best pick of the day: mark one race. Your winner points there count {times(n.race_best_times)}.</li>}
          </ul>
        </details>
      )}
      <Link href="/race-picks/words" className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Racing words</Link>
    </div>
  );
}
