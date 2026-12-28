import { Card } from "@core/ui/card";
import { listLogs, type TrainingLogFull } from "../../data/rides";
import { distWords, type Units } from "../../domain/ride-core";
import { startWords } from "../../domain/ride-show";
import { MergeForm } from "./merge-form";
import { MoveForm } from "./move-form";
import { VisibilityForm } from "./visibility-form";

type Props = { log: TrainingLogFull; horses: { id: string; name: string }[]; units: Units; tz: string; files: boolean };

/** The owner's tools: who sees the ride, which horse, merging and the file. */
export async function ToolsCard({ log, horses, units, tz, files }: Props) {
  const gps = log.source !== "manual" && Boolean(log.route);
  const same = gps ? (await listLogs({ from: log.on_date })).rows.filter((r) => r.source !== "manual" && r.id !== log.id && r.on_date === log.on_date && r.animal_id === log.animal_id) : [];
  return (
    <Card className="grid gap-5">
      <VisibilityForm logId={log.id} current={log.visibility} />
      {log.kind !== "fitness" && horses.length > 0 && <MoveForm logId={log.id} horses={horses} current={log.animal_id} />}
      {same.length > 0 && (
        <MergeForm logId={log.id} choices={same.map((r) => ({ id: r.id, name: [r.started_at ? startWords(r.started_at, tz) : r.what, distWords(r.distance_m, units)].filter(Boolean).join(", ") }))} />
      )}
      {files && log.route && <a href={`/api/ride/${log.id}/gpx`} download className="btn btn-secondary min-h-12 justify-self-start">Download as a GPX file</a>}
    </Card>
  );
}
