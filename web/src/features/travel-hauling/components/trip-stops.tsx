import Link from "next/link";
import { Badge, Card } from "@core/ui";
import { removeStopAction } from "../actions/remove-stop";
import type { SharedStop } from "../data/trip-plan";
import type { TripStop } from "../data/trip-stops";
import { STOP_REASONS, wordFor } from "../domain/words";
import { whenWords } from "./trip-format";
import { TripMapLink } from "./trip-map-link";
import { TripRemove } from "./trip-remove";
import { TripStopMove, TripStopReach } from "./trip-stop-buttons";
import { TripStopForm } from "./trip-stop-form";

function StopFacts({ s }: { s: SharedStop & { booked?: boolean } }) {
  const when = whenWords(s.arrive_on, s.arrive_time);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="long-text"><span className="text-muted">{wordFor(STOP_REASONS, s.reason)}:</span> <span className="font-bold">{s.name}</span></p>
        {s.booked && <Badge tone="teal">Booked</Badge>}
        {s.reached_at && <Badge tone="ok">Been here</Badge>}
      </div>
      {s.place && <p className="long-text">{s.place}</p>}
      {(when || s.nights) && <p>{[when, s.nights ? `${s.nights} ${s.nights === 1 ? "night" : "nights"}` : ""].filter(Boolean).join(" · ")}</p>}
      {s.confirmation && <p className="long-text">Confirmation: {s.confirmation}</p>}
      {s.phone && <p><a href={`tel:${s.phone.replace(/[^0-9+]/g, "")}`} className="inline-flex min-h-11 items-center font-semibold">Call {s.phone}</a></p>}
      {s.notes && <p className="long-text whitespace-pre-line">{s.notes}</p>}
      {(s.lat !== null || s.place) && <div><TripMapLink query={s.lat !== null && s.lng !== null ? `${s.lat},${s.lng}` : `${s.name}, ${s.place}`} about={s.name} /></div>}
    </>
  );
}

/** The route in order. `edit` is set for the owner; `hand` may mark "We're here". */
export function TripStopList({ tripId, stops, failed, hand, edit }: {
  tripId: string; stops: SharedStop[]; failed: boolean; hand: boolean; edit?: { rows: TripStop[]; choices: { id: string; label: string }[]; findHref: string };
}) {
  return (
    <section aria-labelledby="stops-h" className="grid gap-3">
      <h2 id="stops-h" className="text-[20px]">Stops on the way</h2>
      {failed && <p role="alert" className="error-box">The stops didn&rsquo;t load. Reload the page to see them.</p>}
      {!failed && stops.length === 0 && <p className="text-muted">No stops yet.{edit && <> <Link href={edit.findHref}>Find a stop</Link> or add one below.</>}</p>}
      {stops.length > 0 && (
        <ol className="grid gap-3">
          {stops.map((s, i) => {
            const own = edit?.rows.find((r) => r.id === s.id);
            return (
              <li key={s.id}>
                <Card className="grid gap-2">
                  <StopFacts s={own ?? s} />
                  {hand && <TripStopReach tripId={tripId} rowId={s.id} name={s.name} reached={Boolean(s.reached_at)} />}
                  {own && (
                    <>
                      <TripStopMove tripId={tripId} rowId={s.id} name={s.name} first={i === 0} last={i === stops.length - 1} />
                      <details className="rounded-[12px] border border-line px-3 py-1">
                        <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Change this stop<span className="sr-only">: {s.name}</span></summary>
                        <TripStopForm tripId={tripId} stop={own} />
                      </details>
                      <TripRemove action={removeStopAction} fields={{ trip: tripId, row: s.id }} label={`Remove ${s.name}`} confirmLabel={`Tap again to remove ${s.name}`} />
                    </>
                  )}
                </Card>
              </li>
            );
          })}
        </ol>
      )}
      {edit && (
        <>
          <details className="rounded-[12px] border border-line bg-card px-3 py-1">
            <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Add a stop</summary>
            <TripStopForm tripId={tripId} choices={edit.choices} />
          </details>
          {stops.length > 0 && <p><Link href={edit.findHref} className="inline-flex min-h-11 items-center font-semibold">Find a stop</Link></p>}
        </>
      )}
    </section>
  );
}
