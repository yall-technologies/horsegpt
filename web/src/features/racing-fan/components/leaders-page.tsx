import { getTz } from "@core/config/tz";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { todayIn } from "@/lib/care-dates";
import { raceBoard } from "../data/boards";
import { mySettings } from "../data/me";
import { raceNumbers } from "../data/numbers";
import { boardHref, readBoardQuery, type Params } from "../domain/board-query";
import { daysBack, spanDates } from "../domain/spans";
import { BoardFilters } from "./board-filters";
import { BoardList } from "./board-list";
import { HeldPoints } from "./held-points";
import { LocalLegend } from "./local-legend";
import { RaceFrame } from "./race-frame";
import { ResultsHidden } from "./results-hidden";

export async function LeadersPage({ searchParams }: { searchParams: Promise<Params> }) {
  const q = readBoardQuery(await searchParams);
  const [tz, settings, experts] = await Promise.all([getTz(), mySettings(), q.view === "share" ? raceNumbers(["race_experts_days", "race_experts_least"]) : null]);
  const today = todayIn(tz), hidden = settings.hide_results && !q.show;
  const days = experts ? daysBack(today, experts.race_experts_days) : spanDates(q.span, today);
  const unread = q.view === "share" && !experts;
  const board = hidden || unread ? null : await raceBoard({ ...days, track: q.track, discipline: q.sport, scope: q.who, sort: q.view, least: experts?.race_experts_least });
  return (
    <RaceFrame tab="leaders" title="Leaders" sub="Who picks best, for fun and points.">
      <BoardFilters q={q} />
      {experts && <p>Share of winner picks that won in the last {experts.race_experts_days} days. At least {experts.race_experts_least} picks.</p>}
      <p className="text-[15px] text-muted">Points on a race whose results a member typed wait until another member confirms them.</p>
      {hidden ? <ResultsHidden href={boardHref(q, { show: true })} /> : (
        <>
          {q.track && <LocalLegend track={q.track} today={today} />}
          {!q.track && !q.sport && <HeldPoints {...days} />}
          {!board || board.state === "error" ? <ErrorState title="The leaders didn&rsquo;t load." body="Reload the page to try again." />
            : board.state === "missing" ? <EmptyState icon="trophy" title="Race picks aren&rsquo;t switched on yet" body="Leaders show here once it opens." />
              : !board.rows.length ? <EmptyState icon="trophy" title="No scored picks yet" body="When a race has results, the picks on it are scored and show up here." action={{ label: "See the races", href: "/race-picks" }} />
                : <BoardList rows={board.rows} label="Leaders" show={q.view} />}
        </>
      )}
    </RaceFrame>
  );
}
