import { notFound } from "next/navigation";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { oneRace } from "../data/races";
import { closesAt, coversResults, phaseOf, runnerLabel } from "../domain/race";
import { BackToRaces } from "./back-to-races";
import { ConfirmResults } from "./confirm-results";
import { Countdown } from "./countdown";
import { Field } from "./field";
import { MemberPicks } from "./member-picks";
import { NoBets } from "./no-bets";
import { PickSection } from "./pick-section";
import { PointsLine } from "./points-line";
import { RaceHeading } from "./race-heading";
import { RaceLinks } from "./race-links";
import { raceLoad } from "./race-load";
import { RacePoints } from "./race-points";
import { ResultsHidden } from "./results-hidden";
import { RunRace } from "./run-race";
import { VoteRace } from "./vote-race";
import { Watch } from "./watch";

export async function RacePage({ params, searchParams }: { params: Promise<{ cardId: string }>; searchParams: Promise<{ added?: string; show?: string }> }) {
  const [{ cardId }, ask] = await Promise.all([params, searchParams]);
  const found = await oneRace(cardId);
  if (found.state === "none") notFound();
  const race = found.race;
  if (found.state !== "ok" || !race) {
    return (
      <div className="mx-auto grid max-w-[1000px] gap-4 [&>*]:min-w-0">
        <div><BackToRaces /><NoBets /></div>
        {found.state === "missing" ? <EmptyState icon="flag" title="Race picks aren't switched on yet" body="Nothing was lost. Try again later." />
          : <ErrorState title="This race didn't load." body="It may be a weak signal. Reload the page to try again." />}
      </div>
    );
  }
  const d = await raceLoad(race);
  const lock = d.numbers?.race_lock_minutes ?? 0;
  const phase = phaseOf(race, lock, d.now), open = phase === "open", official = phase === "official";
  const userId = d.me?.userId ?? "";
  // Whoever typed the results has already seen them.
  const rows = d.runners.rows;
  const hidden = coversResults(d.settings.hide_results && race.results_by !== userId && ask.show !== "1", race, rows, d.form.rows);
  const names = new Map(rows.map((e) => [e.id, runnerLabel(race, e)]));
  const finish = official && !hidden ? Object.fromEntries(rows.flatMap((e) => (e.finish_pos ? [[e.id, e.finish_pos]] : []))) : null;
  const mine = d.picks.rows.find((p) => p.is_me) ?? null;
  const canRun = race.source === "typed" && (race.created_by === userId || Boolean(d.me?.isAdmin));
  const myPoints = finish ? (d.score?.points ?? null) : null;

  return (
    <div className="mx-auto grid max-w-[1000px] gap-6 [&>*]:min-w-0">
      <div>
        <BackToRaces />
        <RaceHeading race={race} phase={phase} horses={d.runners.state === "ok" ? rows.length : null} tz={d.tz} />
        <NoBets />
        {ask.added && <p role="status" className="mt-3 rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2">Race saved. Post your pick below.</p>}
      </div>
      <div className="grid gap-3">
        <Countdown end={closesAt(race, lock)} open={open} now={d.now} />
        <Watch race={race} streams={d.streams} hidden={hidden} />
        {hidden && <ResultsHidden href={`/race-picks/${race.id}?show=1`} />}
        {official && !hidden && <ConfirmResults race={race} counts={d.confirms} userId={userId} />}
      </div>
      <Field race={race} runners={d.runners} form={d.form} shares={d.shares.rows} closed={!open} line={d.lineOn} hidden={hidden} canRun={canRun} />
      <div className="grid gap-3">
        <PickSection cardId={race.id} open={open} loaded={d.picks.state === "ok"} horsesLoaded={d.runners.state === "ok"} mine={mine} best={d.best} times={d.bestOn ? (d.numbers?.race_best_times ?? null) : null} names={names} finish={finish} points={myPoints}
          options={rows.filter((e) => !e.scratched).map((e) => ({ id: e.id, label: names.get(e.id) ?? e.horse_name }))} />
        {d.numbers && <PointsLine n={d.numbers} />}
      </div>
      <MemberPicks picks={d.picks} open={open} total={d.shares.rows.find((s) => s.entry_id === null)?.total ?? 0} board={d.board.rows} names={names} finish={finish} myPoints={myPoints} />
      {official && !hidden && <RacePoints board={d.board} />}
      {official && d.votesOn && <VoteRace cardId={race.id} />}
      <RaceLinks race={race} />
      {canRun && <RunRace race={race} runners={rows} open={open} hidden={official && hidden} line={d.lineOn} tz={d.tz} />}
    </div>
  );
}
