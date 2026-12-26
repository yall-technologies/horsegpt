import { Card } from "@core/ui/card";
import { confirmRunAction } from "../../actions/confirm-run";
import type { Marker, Run } from "../../data/places";
import { runWords, type Units } from "../../domain/ride-core";
import { MS_PER_SECOND } from "@core/config/units";
import { LineDrawing } from "./line-drawing";
import { shortDist } from "./words";

/** One run: its path over the markers, its GPS time and how close it came to each marker. */
export function RunView({ run, title, when, markers, units }: { run: Run; title: string; when: string; markers: Marker[]; units: Units }) {
  return (
    <Card className="grid content-start gap-2">
      <h3 className="long-text">{title}</h3>
      <p className="text-muted">{when}</p>
      <p className="num text-[24px] font-bold">{runWords(run.seconds * MS_PER_SECOND)}</p>
      <LineDrawing units={units} label={`Path of the run on ${when} over your markers`} lines={[{ pts: run.path }]}
        spots={markers.map((m, i) => ({ lng: m.lng, lat: m.lat, tag: String(i + 1) }))} />
      <ul aria-label={`Closest to each marker, ${title}`}>
        {run.marks.map((m, i) => <li key={i} className="long-text">Closest to {m.name}: {shortDist(m.closest_m, units)}</li>)}
      </ul>
      <form action={confirmRunAction} className="flex flex-wrap gap-2">
        <input type="hidden" name="runId" value={run.id} />
        {!run.confirmed && <button type="submit" name="answer" value="yes" className="btn btn-primary">That&apos;s a run</button>}
        <button type="submit" name="answer" value="no" className="btn btn-secondary">{run.confirmed ? "Remove this run" : "Not a run"}</button>
      </form>
    </Card>
  );
}
