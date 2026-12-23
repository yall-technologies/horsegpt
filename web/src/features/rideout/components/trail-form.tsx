"use client";
import { useActionState } from "react";
import { Button, Card } from "@core/ui";
import { saveTrailAction, type TrailResult } from "../actions/save-trail";
import { trailMilesTenths } from "../domain/trail-gps";
import { useTrack } from "./use-track";

const TENTHS = 10;

export function TrailForm({ horseUuid }: { horseUuid: string }) {
  const [state, action, busy] = useActionState(saveTrailAction, null as TrailResult | null);
  const track = useTrack();
  const miles = (trailMilesTenths(track.points) / TENTHS).toFixed(1);
  return (
    <Card>
      <p className="num text-center text-[56px] font-bold leading-none tracking-[-.04em]">{miles}</p>
      <p className="mt-1 text-center text-[15px] text-muted">{track.riding ? "miles so far" : "miles"}</p>
      <form action={action} className="mt-5 grid gap-3">
        <input type="hidden" name="horseUuid" value={horseUuid} />
        <input type="hidden" name="gpsJson" value={JSON.stringify(track.points)} />
        <Button variant={track.points.length > 1 && !track.riding ? "secondary" : "primary"} onClick={track.riding ? track.stop : track.start}>
          {track.riding ? "Stop ride" : track.points.length > 1 ? "Start over" : "Start ride"}
        </Button>
        {!track.riding && track.points.length > 1 ? <Button type="submit" variant="primary" disabled={busy}>Save ride</Button> : null}
        <p role="status" className="text-center text-[14px] text-muted">
          {track.error ?? state?.message ?? (track.riding ? "Keep this screen open while you ride." : "Your phone will ask to use your location.")}
        </p>
      </form>
    </Card>
  );
}
