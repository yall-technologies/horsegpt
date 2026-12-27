import { Card } from "@core/ui";
import type { TripUpdate } from "../data/trip-people";
import { UPDATE_KINDS, wordFor } from "../domain/words";
import { TripCheckInForm } from "./trip-checkin-form";
import { momentWords } from "./trip-format";
import { TripMapLink } from "./trip-map-link";

export function TripRoad({ tripId, roadStatus, updates, failed, tz, canAct, barnTrip }: {
  tripId: string; roadStatus: string; updates: TripUpdate[]; failed: boolean; tz: string; canAct: boolean; barnTrip: boolean;
}) {
  return (
    <section aria-labelledby="road-h" className="grid gap-3">
      <h2 id="road-h" className="text-[20px]">Road check-in</h2>
      <p className="text-muted">{barnTrip ? "Everyone who said yes to this trip gets these. It’s a barn trip, so everyone on the barn’s team can see them too, with your note and your spot on the map." : "Everyone who said yes to this trip gets these."}</p>
      {canAct && <TripCheckInForm tripId={tripId} roadStatus={roadStatus} headingHome={updates.some((u) => u.kind === "heading_home")} />}
      {failed && <p role="alert" className="error-box">The check-ins didn&rsquo;t load. Reload the page to see them.</p>}
      {!failed && updates.length === 0 && <p className="text-muted">No check-ins yet.</p>}
      {updates.length > 0 && (
        <ul className="grid gap-2">
          {updates.map((u) => (
            <li key={u.id}>
              <Card className="grid gap-1">
                <p className="font-bold">{wordFor(UPDATE_KINDS, u.kind)}</p>
                <p className="text-[14.5px] text-muted">{u.mine ? "You" : u.by_name ?? "A member"} · {momentWords(u.created_at, tz)}</p>
                {u.body && <p className="long-text whitespace-pre-line">{u.body}</p>}
                {u.lat !== null && u.lng !== null && <div><TripMapLink query={`${u.lat},${u.lng}`} about={`${wordFor(UPDATE_KINDS, u.kind)}, ${momentWords(u.created_at, tz)}`} /></div>}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
