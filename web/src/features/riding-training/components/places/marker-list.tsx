import { Card } from "@core/ui/card";
import { ConfirmButton } from "@core/ui/confirm-button";
import { deleteMarkerAction } from "../../actions/delete-marker";
import type { Marker } from "../../data/places";
import { haversine } from "../../domain/track-math";
import { ChangeMarker } from "./marker-forms";
import type { GpsSettings } from "./gps-form";
import { feetToMetres, shortDist } from "./words";

const ALL_PAIRS_UNDER = 5;

/** The distance between markers, next to the pattern's own when it has a shape. */
function Distances({ markers, shape, gps }: { markers: Marker[]; shape: [number, number][] | undefined; gps: GpsSettings }) {
  const pairs = markers.flatMap((a, i) => markers.slice(i + 1, markers.length < ALL_PAIRS_UNDER ? undefined : i + 2).map((b, k) => ({ a, b, i, j: i + 1 + k })));
  if (!pairs.length) return null;
  return (
    <Card>
      <h2 className="mb-2">Between markers</h2>
      <ul className="grid gap-1" aria-label="Distances between markers">
        {pairs.map(({ a, b, i, j }) => {
          const p = shape?.[i], q = shape?.[j];
          const should = p && q ? feetToMetres(Math.hypot(p[0] - q[0], p[1] - q[1])) : null;
          return (
            <li key={`${a.id}-${b.id}`} className="long-text">
              {a.name} to {b.name}: about {shortDist(haversine([a.lng, a.lat], [b.lng, b.lat]), gps.units)}
              {should !== null && <span className="text-muted"> (the pattern has {shortDist(should, gps.units)})</span>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

export function MarkerList({ placeId, markers, shape, gps }: { placeId: string; markers: Marker[]; shape: [number, number][] | undefined; gps: GpsSettings }) {
  return (
    <>
      <ul className="grid gap-3" aria-label="Markers">
        {markers.map((m, i) => (
          <li key={m.id}>
            <Card className="grid gap-2">
              <p className="font-semibold long-text">{i + 1}. {m.name}</p>
              <p className="text-muted">Averaged from {m.samples} readings{m.accuracy_m === null ? "" : `, phone said within about ${shortDist(m.accuracy_m, gps.units)}`}.</p>
              <details>
                <summary className="min-h-12 cursor-pointer py-3 font-semibold">Change {m.name}</summary>
                <div className="grid gap-3">
                  <ChangeMarker placeId={placeId} markerId={m.id} name={m.name} gps={gps} />
                  <form action={deleteMarkerAction}>
                    <input type="hidden" name="markerId" value={m.id} />
                    <ConfirmButton label={`Remove ${m.name}`} confirmLabel="Tap again to remove" className="btn btn-secondary" />
                  </form>
                </div>
              </details>
            </Card>
          </li>
        ))}
      </ul>
      <Distances markers={markers} shape={shape} gps={gps} />
    </>
  );
}
