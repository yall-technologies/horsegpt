import Link from "next/link";
import { readLiveFlag } from "@core/policy/live-flag";
import { Card } from "@core/ui/card";
import { votesBetween } from "../data/boards";
import { raceName, type Race } from "../domain/race";

/** The race members voted the best of the day, among these. */
export async function RaceOfDay({ day, races }: { day: string; races: Race[] }) {
  if (!(await readLiveFlag("race_votes"))) return null;
  const votes = (await votesBetween(day, day)).rows;
  const top = races.flatMap((race) => votes.filter((v) => v.card_id === race.id).map((v) => ({ race, votes: v.votes }))).sort((a, b) => b.votes - a.votes)[0];
  if (!top) return null;
  return (
    <Card tone="cream">
      <p className="long-text"><strong>Race of the day:</strong> <Link href={`/race-picks/${top.race.id}`} className="inline-flex min-h-12 items-center underline">{raceName(top.race)}</Link>, {top.votes} {top.votes === 1 ? "vote" : "votes"}</p>
    </Card>
  );
}
