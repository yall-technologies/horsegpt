import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { ErrorState } from "@core/ui/error-state";
import { PageHeader } from "@core/ui/page-header";
import { shortDate, todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { deletePlaceAction } from "../actions/delete-place";
import { LineDrawing } from "../components/places/line-drawing";
import { AddMarker } from "../components/places/marker-forms";
import { MarkerList } from "../components/places/marker-list";
import { RunsSection } from "../components/places/runs-section";
import { SwitchedOff } from "../components/places/switched-off";
import { gpsHonesty } from "../components/places/words";
import { rideList } from "../data/lists";
import { loadRideRules } from "../data/load-rules";
import { getPlace, listRuns } from "../data/places";
import { listRoutes } from "../data/rides";
import { getUnits } from "../data/units";
import { distWords } from "../domain/ride-core";
import { distanceToLine } from "../domain/local-xy";

const RIDES_LOOKED_AT = 40;

export const arenaPlaceMetadata: Metadata = { title: "Arena markers" };

export async function ArenaPlacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ a?: string; b?: string }> }) {
  const [{ id }, sp, rules] = await Promise.all([params, searchParams, loadRideRules()]);
  if (!rules.on.markers) return <SwitchedOff title="Arena markers" />;
  const { place, markers, failed } = await getPlace(id);
  if (failed) return <ErrorState title="This place didn't load." body="Reload the page to try again." />;
  if (!place) notFound();
  const [patterns, runs, rides, units, tz] = await Promise.all([rideList("pattern"), listRuns(place.id), listRoutes(RIDES_LOOKED_AT), getUnits(), getTz()]);
  const pattern = patterns.rows.find((p) => p.key === place.pattern);
  const gps = { samples: rules.markerSamples, ignoreM: rules.gpsIgnoreM, units };
  const today = todayIn(tz);
  const when = (ms: number) => `${shortDate(ymdIn(new Date(ms), tz), today)} at ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(ms)}`;
  const near = rides.rows.filter((r) => distanceToLine([place.lng, place.lat], r.route?.coordinates ?? []) <= place.radius_m)
    .map((r) => ({ id: r.id, name: `${shortDate(r.on_date, today)}, ${distWords(r.distance_m, units)}` }));
  return (
    <>
      <PageHeader title={place.name} sub={pattern ? `${pattern.label}. ${pattern.detail.note ?? ""}` : "Mark the spots that matter here."} />
      <p className="mb-4 text-muted">{gpsHonesty(units)}</p>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          <LineDrawing units={units} label={`Your markers at ${place.name}, drawn to scale`} lines={[]} spots={markers.map((m, i) => ({ lng: m.lng, lat: m.lat, tag: String(i + 1) }))} />
          <Card>
            <h2 className="mb-3">Add a marker</h2>
            <p className="mb-3 text-muted">Walk to it, stand still, then tap the button.</p>
            <AddMarker placeId={place.id} nextName={pattern?.detail.marks?.[markers.length] ?? `Marker ${markers.length + 1}`} gps={gps} />
          </Card>
        </div>
        <div className="grid content-start gap-3">
          <MarkerList placeId={place.id} markers={markers} shape={pattern?.detail.shape} gps={gps} />
        </div>
      </div>
      <div className="mt-6">
        <RunsSection placeId={place.id} runs={runs.rows} failed={runs.failed} rides={near} markers={markers} units={units} when={when} a={sp.a} b={sp.b} />
      </div>
      <form action={deletePlaceAction} className="mt-8">
        <input type="hidden" name="placeId" value={place.id} />
        <ConfirmButton label="Remove this place and its markers" confirmLabel="Tap again to remove" className="btn btn-secondary" />
      </form>
    </>
  );
}
