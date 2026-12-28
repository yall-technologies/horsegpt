import { ErrorState } from "@core/ui/error-state";
import { raceBoard } from "../data/boards";
import { BoardList } from "./board-list";

/** Who picked best on one day, at one track or at all of them. */
export async function DayBoard({ day, track }: { day: string; track: string }) {
  const board = await raceBoard({ from: day, to: day, track });
  return (
    <section aria-labelledby="day-leaders" className="grid gap-3">
      <h2 id="day-leaders" className="text-[19px]">Leaders for the day</h2>
      {board.state === "error" ? <ErrorState title="The leaders didn&rsquo;t load." body="Reload the page to try again." />
        : board.rows.length ? <BoardList rows={board.rows} label="Leaders for the day" />
          : <p className="text-muted">No scored picks yet. They show here once results are in.</p>}
    </section>
  );
}
