import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { leagueDays, type OneLeague } from "../data/leagues";
import { mySettings } from "../data/me";
import { matchTable, players, pointsTable, standingTable } from "../domain/league";
import { MatchList } from "./match-list";
import { TableLines } from "./table-lines";

/** The table of a league, worked out its own way for each game. Kept back until asked when the member hides results. */
export async function LeagueTable({ league: l, today, show }: { league: OneLeague; today: string; show: boolean }) {
  const { starts_on: starts, ends_on: ends, game } = l;
  if (!starts || !ends || !game) return null;
  const [days, settings] = await Promise.all([leagueDays(l.id), mySettings()]);
  if (days.state !== "ok") return <ErrorState title="The table didn't load" body="Try again in a minute." />;
  if (settings.hide_results && !show && days.rows.some((r) => r.race_date)) {
    return (
      <div className="grid justify-items-start gap-2 rounded-[16px] border border-line bg-card p-4">
        <p>Results in. The table is hidden until you ask.</p>
        <ButtonLink href={`/race-picks/leagues/${l.id}?show=1`} variant="primary">Show the table</ButtonLink>
      </div>
    );
  }
  const all = players(days.rows);
  const lines = game === "last_standing" ? standingTable(all, l.lives) : game === "head_to_head" ? matchTable(all, starts, ends, today) : pointsTable(all);
  return (
    <>
      {game === "head_to_head" && <MatchList players={all} starts={starts} ends={ends} today={today} />}
      <section aria-labelledby="table-h" className="grid gap-2">
        <h2 id="table-h" className="text-[18px]">Table</h2>
        {!lines.length ? <EmptyState icon="ribbon" title="Nobody is in the table yet" body="Join, or invite people, and make your picks." /> : <TableLines lines={lines} />}
      </section>
    </>
  );
}
