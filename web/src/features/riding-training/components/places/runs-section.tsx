import { Card } from "@core/ui/card";
import { ErrorState } from "@core/ui/error-state";
import { findPlaceRunsAction } from "../../actions/find-place-runs";
import type { Marker, Run } from "../../data/places";
import { runWords, type Units } from "../../domain/ride-core";
import { MS_PER_SECOND } from "@core/config/units";
import { ActionForm } from "./action-form";
import { RunView } from "./run-view";

type Props = { placeId: string; runs: Run[]; failed: boolean; rides: { id: string; name: string }[]; markers: Marker[]; units: Units; when: (ms: number) => string; a?: string; b?: string };

export function RunsSection({ placeId, runs, failed, rides, markers, units, when, a, b }: Props) {
  const waiting = runs.filter((r) => !r.confirmed), kept = runs.filter((r) => r.confirmed);
  const best = [...kept].sort((x, y) => x.seconds - y.seconds)[0], last = kept[0];
  const left = kept.find((r) => r.id === a) ?? best, right = kept.find((r) => r.id === b) ?? (last?.id === left?.id ? kept[1] : last);
  const name = (r: Run) => `${runWords(r.seconds * MS_PER_SECOND)}, ${when(r.from_ms)}`;
  const view = (r: Run, title: string) => <RunView key={r.id} run={r} title={title} when={when(r.from_ms)} markers={markers} units={units} />;
  return (
    <section aria-labelledby="runs-h" className="grid gap-3">
      <h2 id="runs-h">Runs</h2>
      <p className="text-muted">Times are GPS times, not official.</p>
      {rides.length ? (
        <Card>
          <ActionForm action={findPlaceRunsAction} submit="Look for runs" icon="search">
            <input type="hidden" name="placeId" value={placeId} />
            <div className="field">
              <label htmlFor="run-ride">Ride near this place</label>
              <select id="run-ride" name="logId" className="input min-h-14 appearance-auto">{rides.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
            </div>
          </ActionForm>
        </Card>
      ) : <p className="text-muted">Track a ride here with your phone, then come back to look for runs.</p>}
      {failed && <ErrorState title="Your runs didn't load." body="Reload the page to try again." />}
      {waiting.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2" role="group" aria-label="Found, waiting for your yes">{waiting.map((r) => view(r, "Found: is this a run?"))}</div>
      )}
      {left && (
        <div className="grid gap-3 md:grid-cols-2" role="group" aria-label="Your runs side by side">
          {view(left, left.id === best?.id ? "Best run" : left.id === last?.id ? "Last run" : "Run")}
          {right && right.id !== left.id && view(right, right.id === last?.id ? "Last run" : right.id === best?.id ? "Best run" : "Run")}
        </div>
      )}
      {kept.length > 2 && (
        <Card>
          <form method="get" className="grid gap-3 md:grid-cols-3 md:items-end">
            {(["a", "b"] as const).map((key) => (
              <div className="field" key={key}>
                <label htmlFor={`cmp-${key}`}>{key === "a" ? "First run to compare" : "Second run to compare"}</label>
                <select id={`cmp-${key}`} name={key} defaultValue={(key === "a" ? left : right)?.id} className="input min-h-14 appearance-auto">
                  {kept.map((r) => <option key={r.id} value={r.id}>{name(r)}</option>)}
                </select>
              </div>
            ))}
            <button type="submit" className="btn btn-secondary min-h-14">Compare</button>
          </form>
        </Card>
      )}
    </section>
  );
}
