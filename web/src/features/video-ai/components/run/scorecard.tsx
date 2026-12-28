import type { LegRow } from "../../domain/scorecard";
import type { PatternSize, RunDetail, RunMark } from "../../domain/run-types";
import { Crossings } from "./crossings";
import { LegsTable } from "./legs-table";
import { PatternMap } from "./pattern-map";
import { StickFigures } from "./stick-figure";
import { TimeLost } from "./time-lost";
import { TurnNumbersList } from "./turn-numbers";

export const SPEED_NOTE = "Speeds are a lowest speed: the straight line between turns divided by the time. The horse ran farther, so it went faster than this.";

type Props = { run: RunDetail; rows: LegRow[]; marks: RunMark[]; size: PatternSize | null; turnWord: string; full: boolean; posterUrl: string | null };

/** The numbers of a run. With the scorecard switched off, only the splits. */
export function Scorecard({ run, rows, marks, size, turnWord, full, posterUrl }: Props) {
  const turns = run.numbers.turns ?? [];
  return (
    <div className="grid gap-4">
      {rows.length ? <LegsTable rows={rows} full={full} /> : (
        <p className="rounded-[14px] border border-line bg-side p-4">
          No split times on this run yet. {run.mine || run.coach ? "Mark each turn with the tools under the video and the splits fill in." : "The turns haven’t been marked."}
        </p>
      )}
      {full && (
        <>
          {rows.some((r) => r.mph !== null) && <p className="text-[14px] text-muted">{SPEED_NOTE}</p>}
          <TimeLost rows={rows} marks={run.marks} turnWord={turnWord} />
          <TurnNumbersList turns={turns} turnWord={turnWord} />
          <PatternMap size={size} rows={rows} turns={turns} turnWord={turnWord} />
          <Crossings marks={marks} startMs={run.start_ms} turnWord={turnWord} />
          <StickFigures figures={run.numbers.figures ?? []} turnWord={turnWord} posterUrl={posterUrl} />
        </>
      )}
    </div>
  );
}
