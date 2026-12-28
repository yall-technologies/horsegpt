import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { raceNumbers } from "../data/numbers";

const KEYS = ["race_points_win", "race_points_place", "race_points_show", "race_points_exacta", "race_points_longshot", "race_longshot_share", "race_longshot_least", "race_best_times"] as const;

/** The rules of the points, with the numbers as they are set today, and the way to the racing words. */
export async function PointsHelp() {
  const [n, best] = await Promise.all([raceNumbers(KEYS), readLiveFlag("race_best_pick")]);
  return (
    <div className="grid gap-2">
      {n && (
        <details className="rounded-[16px] border border-line bg-card px-4">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">How points work</summary>
          <ul className="grid gap-2 pb-4">
            <li>Winner: {n.race_points_win} points when your horse finishes first.</li>
            <li>First or second: {n.race_points_place} points when your horse finishes first or second.</li>
            <li>Top three: {n.race_points_show} points when your horse finishes in the top three.</li>
            <li>First and second in order: {n.race_points_exacta} points when you name both, the right way round.</li>
            <li>Surprise winner: {n.race_points_longshot} more points when your winner was picked by {n.race_longshot_share}% of members or fewer. The race needs at least {n.race_longshot_least} winner picks.</li>
            {best && <li>Best pick of the day: mark one race. Your winner points there count {n.race_best_times} times.</li>}
          </ul>
        </details>
      )}
      <Link href="/race-picks/words" className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">Racing words</Link>
    </div>
  );
}
