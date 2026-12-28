import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@core/ui/button";
import { PrintStyles } from "@/components/tools/print-styles";
import { longDate } from "@/lib/care-dates";
import { formatMs } from "@/lib/tools/runs";
import { videoSwitches } from "../data/rules";
import { getRun, listPatterns } from "../data/runs";
import { crossingLines } from "./run/crossing-lines";
import { legRows, sizeOf } from "../domain/scorecard";
import { BigTime } from "./run/big-time";
import { LegsTable } from "./run/legs-table";
import { PatternMap } from "./run/pattern-map";
import { PrintButton } from "./run/print-button";
import { SPEED_NOTE } from "./run/scorecard";
import { TimeLost } from "./run/time-lost";
import { TurnNumbersList } from "./run/turn-numbers";

export const scorecardMetadata: Metadata = { title: "Run scorecard" };

// A clean page of one run's numbers, made for paper or a PDF.
export async function ScorecardPage({ params }: { params: Promise<{ logId: string }> }) {
  const { logId } = await params;
  const [run, switches] = await Promise.all([getRun(logId), videoSwitches()]);
  if (!run || !switches.scorecard) notFound();
  const [patterns, best] = await Promise.all([listPatterns(), run.best_log ? getRun(run.best_log) : null]);
  const pattern = patterns.find((p) => p.key === run.pattern) ?? null;
  const turnWord = pattern?.turn_word ?? "Turn";
  const rows = legRows(run.splits_ms, pattern, run.size, best?.splits_ms ?? null);
  const turns = run.numbers.turns ?? [];
  const marks = switches.points17 ? run.marks : run.marks.filter((m) => m.part === "nose");
  const crossings = crossingLines(marks, run.start_ms, turnWord);
  return (
    <>
      <PrintStyles />
      <div data-noprint className="mb-4 flex flex-wrap gap-2">
        <PrintButton />
        <ButtonLink href={`/video/${run.log_id}`} variant="ghost">Back to the run</ButtonLink>
      </div>
      <article data-print className="grid max-w-[760px] gap-4">
        <header>
          <h1>{run.horse_name ?? "Timed run"}</h1>
          <p className="text-muted">{[longDate(run.run_on), run.arena, run.event_name, pattern?.name ?? run.pattern].filter(Boolean).join(" · ")}</p>
        </header>
        <BigTime run={run} />
        {rows.length ? <LegsTable rows={rows} full /> : <p>No split times on this run yet.</p>}
        {rows.some((r) => r.mph !== null) && <p className="text-[14px] text-muted">{SPEED_NOTE}</p>}
        <TimeLost rows={rows} marks={run.marks} turnWord={turnWord} />
        <TurnNumbersList turns={turns} turnWord={turnWord} />
        <PatternMap size={sizeOf(pattern, run.size)} rows={rows} turns={turns} turnWord={turnWord} />
        {crossings.length > 0 && (
          <div>
            <h2 className="text-[17px]">Crossings</h2>
            <ul>{crossings.map((c) => <li key={c.key}>{c.text} at <span className="tabular-nums">{formatMs(c.ms)}</span> {c.from}</li>)}</ul>
          </div>
        )}
      </article>
    </>
  );
}
