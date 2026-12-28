import Link from "next/link";
import { ErrorState } from "@core/ui/error-state";
import { TOP_SHOWN } from "../config/limits";
import { raceBoard } from "../data/boards";
import { spanDates } from "../domain/spans";
import { BoardList } from "./board-list";
import { ResultsHidden } from "./results-hidden";

/** This week's first few, on the home screen. */
export async function WeekTop({ today, hidden, showHref }: { today: string; hidden: boolean; showHref: string }) {
  const board = hidden ? null : await raceBoard(spanDates("week", today));
  if (board && board.state !== "error" && !board.rows.length) return null;
  return (
    <section aria-labelledby="week-top" className="grid gap-3">
      <h2 id="week-top" className="text-[19px]">Top this week</h2>
      {!board ? <ResultsHidden href={showHref} />
        : board.state === "error" ? <ErrorState title="The leaders didn&rsquo;t load." body="Reload the page to try again." />
          : <BoardList rows={board.rows.slice(0, TOP_SHOWN)} label="Top this week" />}
      <Link href="/race-picks/leaders" className="inline-flex min-h-12 items-center justify-self-start font-semibold underline">All leaders</Link>
    </section>
  );
}
