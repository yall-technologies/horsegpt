import { Card } from "@core/ui/card";
import { raceBoard } from "../data/boards";
import { raceNumbers } from "../data/numbers";
import { daysBack } from "../domain/spans";

/** The member with the most winners at one track lately. */
export async function LocalLegend({ track, today }: { track: string; today: string }) {
  const n = await raceNumbers(["race_legend_days"]);
  if (!n) return null;
  const first = (await raceBoard({ ...daysBack(today, n.race_legend_days), track, sort: "winners" })).rows[0];
  if (!first?.winners) return null;
  return (
    <Card tone="cream">
      <p className="long-text"><strong>Local legend at {track}:</strong> {first.name}, {first.winners} {first.winners === 1 ? "winner" : "winners"} in {n.race_legend_days} days</p>
    </Card>
  );
}
