import { safeTz } from "@/lib/care-dates";
import { Card } from "@core/ui/card";
import { ActionForm } from "@/components/community/action-form";
import { deleteRace } from "../actions/delete-race";
import { runnerLabel, type Race, type Runner } from "../domain/race";
import { postTime } from "../domain/post-time";
import { todayThere } from "../domain/today-there";
import { AddRunnerForm } from "./add-runner-form";
import { RaceDetailsForm } from "./race-details-form";
import { ResultsForm } from "./results-form";
import { RunnerTools } from "./runner-tools";

/** "Los Angeles" of America/Los_Angeles. */
const placeOf = (tz: string) => safeTz(tz).split("/").pop()!.replaceAll("_", " ");

type Props = { race: Race; runners: Runner[]; open: boolean; hidden: boolean; line: boolean; tz: string };

/** The tools of the member who added a typed race. */
export function RunRace({ race, runners, open, hidden, line, tz }: Props) {
  const running = runners.filter((e) => !e.scratched);
  const official = race.status === "official";
  // The database takes results only after post time, or with none, once the day has come where the race is.
  const results = !hidden && running.length > 0 && (!open || (!race.starts_at && race.race_date <= todayThere(race.tz)));
  return (
    <section aria-labelledby="owner-h" className="grid gap-4">
      <h2 id="owner-h" className="text-[19px]">Run this race</h2>
      {open && <Card><h3 className="mb-3 text-[17px]">Add a horse</h3><AddRunnerForm key={runners.length} cardId={race.id} line={line} /></Card>}
      {!official && runners.length > 0 && <Card><h3 className="mb-3 text-[17px]">Scratches</h3><RunnerTools runners={runners} mayRemove={open} /></Card>}
      <Card><h3 className="mb-3 text-[17px]">Post time and video</h3>
        <RaceDetailsForm cardId={race.id} time={open ? postTime(race) : null} place={safeTz(race.tz) === tz ? null : placeOf(race.tz)} stream={race.stream_url} replay={race.replay_url} /></Card>
      {results && <Card><h3 className="mb-3 text-[17px]">{official ? "Fix the results" : "Enter results"}</h3>
        <ResultsForm cardId={race.id} horses={running.map((e) => ({ id: e.id, label: runnerLabel(race, e), finish: e.finish_pos }))} /></Card>}
      <ActionForm action={deleteRace} submit="Delete this race" variant="danger" hidden={{ card: race.id }} />
    </section>
  );
}
