import { ErrorState } from "@core/ui/error-state";
import type { Loaded } from "@core/data/safe";
import type { BoardRow } from "../data/boards";
import { BoardList } from "./board-list";

/** Who earned what on this race. */
export function RacePoints({ board }: { board: Loaded<BoardRow> }) {
  return (
    <section aria-labelledby="points-h" className="grid gap-3">
      <h2 id="points-h" className="text-[19px]">Points on this race</h2>
      {board.state === "error" ? <ErrorState title="The points didn't load." body="It may be a weak signal. Reload the page to try again." />
        : board.rows.length === 0 ? <p className="text-muted">No points to show yet. Points from typed results can wait until another member confirms them.</p>
        : <BoardList rows={board.rows} label="Points on this race" />}
    </section>
  );
}
