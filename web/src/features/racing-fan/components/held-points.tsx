import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { myScores } from "../data/me";

/** My points still waiting for another member to confirm typed results. The leaders list leaves them out until then. */
export async function HeldPoints({ from, to }: { from: string; to: string }) {
  const held = (await myScores()).rows.filter((r) => r.held && r.race_date >= from && r.race_date <= to);
  if (!held.length) return null;
  const points = held.reduce((sum, r) => sum + r.points, 0);
  return (
    <Card className="flex flex-wrap items-center gap-2">
      <Badge tone="teal">You</Badge>
      <p><span className="num">{points}</span> {points === 1 ? "point is" : "points are"} waiting for another member to confirm the results.</p>
    </Card>
  );
}
