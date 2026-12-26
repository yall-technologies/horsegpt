import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { longDate, todayIn } from "@/lib/care-dates";
import { ChallengeButtons } from "../components/challenges/challenge-buttons";
import { uuidOrNull } from "../data/action-shared";
import { challengeBoard, listChallenges } from "../data/challenges";
import { loadRideRules } from "../data/load-rules";
import { getUnits } from "../data/units";
import { amountWords, challengeState, measureLabel, placeWords } from "../domain/challenges";

export const challengeMetadata: Metadata = { title: "Challenge" };

export async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rules = await loadRideRules();
  if (!rules.on.challenges) return <><PageHeader title="Challenge" /><EmptyState title="This is switched off right now" body="Challenges aren't available at the moment." /></>;
  if (!uuidOrNull(id)) notFound();
  const [found, board, units, tz] = await Promise.all([listChallenges(id), challengeBoard(id), getUnits(), getTz()]);
  if (found.failed) return <><PageHeader title="Challenge" /><ErrorState title="This challenge didn't load." body="Reload the page to try again." /></>;
  const c = found.rows[0];
  if (!c) notFound();
  const today = todayIn(tz);
  const state = challengeState(c, today);
  return (
    <>
      <Link href="/ride/challenges" className="inline-flex min-h-12 items-center font-semibold">All challenges</Link>
      <PageHeader title={c.title} sub={`${state === "over" ? "Ended. " : state === "soon" ? "Not started yet. " : ""}${longDate(c.starts_on)} to ${longDate(c.ends_on)}. Counts ${measureLabel(c.measure, units).toLowerCase()}${c.target ? `, target ${amountWords(c.measure, c.target, units)}` : ""}.`} />
      <div className="grid gap-4">
        {c.about && <p className="long-text whitespace-pre-line">{c.about}</p>}
        <ChallengeButtons id={c.id} title={c.title} joined={c.joined} mine={c.mine} over={state === "over"} leavePage />
        <section aria-labelledby="board-h" className="grid gap-3">
          <h2 id="board-h">Board</h2>
          <p className="text-[15px] text-muted">Every ride you log between these days counts, even ones only you can see. Others see your name and total, not the rides. Riders with the same total share a place.</p>
          {board.failed ? <ErrorState title="The board didn't load." body="Reload the page to try again." />
            : board.rows.length === 0 ? <p className="rounded-[14px] border border-line bg-side px-4 py-3">No riders yet. Join, then log a ride.</p> : (
              <ol className="grid gap-2" aria-label="Riders">
                {board.rows.map((r, i) => (
                  <li key={i}>
                    <Card className="grid gap-1">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{placeWords(r.place, board.rows)}</span>
                        <span className="long-text">{r.rider_name ?? "Member"}</span>
                        {r.me && <Badge tone="teal">You</Badge>}
                        <span className="ml-auto font-semibold">{amountWords(c.measure, r.have, units)}{c.target && r.have >= c.target ? ", target reached" : ""}</span>
                      </p>
                      {r.check_it && <p className="text-[14.5px] text-muted">Worth a check: one ride here went faster than {rules.outlierMph} mph. That can be a GPS slip, or tracking left on in a truck.</p>}
                    </Card>
                  </li>
                ))}
              </ol>
            )}
        </section>
      </div>
    </>
  );
}
