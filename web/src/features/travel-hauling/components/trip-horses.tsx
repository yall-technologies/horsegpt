import Link from "next/link";
import { Badge, Card } from "@core/ui";
import { removeHorseAction } from "../actions/remove-horse";
import type { TripHorseEdit } from "../data/trip-horses";
import { HORSE_STATUS, wordFor } from "../domain/words";
import { whenWords } from "./trip-format";
import { TripHorseForm } from "./trip-horse-form";
import { TripHorseMarks } from "./trip-horse-marks";
import { TripRemove } from "./trip-remove";

export type HorseLine = {
  key: string; rowId: string | null; name: string; status: string | null; details: Partial<TripHorseEdit>; fromBoard?: boolean; removable?: boolean;
};
const TONES = { loaded: "teal", delivered: "ok" } as const;

function Details({ d }: { d: Partial<TripHorseEdit> }) {
  const stop = (place?: string | null, on?: string | null, at?: string | null) => [place, whenWords(on ?? null, at ?? null)].filter(Boolean).join(", ");
  const lines = [["Feed", d.feed_notes], ["Care", d.care_notes], ["Pick up", stop(d.pickup_place, d.pickup_on, d.pickup_time)],
    ["Drop off", stop(d.dropoff_place, d.dropoff_on, d.dropoff_time)], ["Stall", d.stall]].filter(([, v]) => v);
  return <>{lines.map(([k, v]) => <p key={k} className="long-text whitespace-pre-line"><span className="font-semibold">{k}:</span> {v}</p>)}</>;
}

/** `owner` may change details; `hand` may mark horses loaded and delivered. */
export function TripHorses({ tripId, lines, failed, owner, hand }: { tripId: string; lines: HorseLine[]; failed: boolean; owner: boolean; hand: boolean }) {
  return (
    <section aria-labelledby="horses-h" className="grid gap-3">
      <h2 id="horses-h" className="text-[20px]">Horses</h2>
      {failed && <p role="alert" className="error-box">The horse details didn&rsquo;t load. Reload the page to see them.</p>}
      {lines.length === 0 && (
        <p className="text-muted">No horses on this trip yet.{owner && <> <Link href={`/travel/trips/${tripId}/edit`}>Pick your horses</Link> or add somebody else&rsquo;s below.</>}</p>
      )}
      {lines.length > 0 && (
        <ul className="grid gap-3">
          {lines.map((l) => (
            <li key={l.key}>
              <Card className="grid gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="long-text font-bold">{l.name}</p>
                  {l.status && <Badge tone={TONES[l.status as keyof typeof TONES] ?? "neutral"}>{wordFor(HORSE_STATUS, l.status)}</Badge>}
                </div>
                {l.details.owner_name && <p>Belongs to {l.details.owner_name}</p>}
                {l.fromBoard && <p>Came from the hauling board. <Link href="/travel/haul/requests">See the request</Link></p>}
                <Details d={l.details} />
                {hand && l.status && <TripHorseMarks tripId={tripId} rowId={l.rowId} animalId={l.details.animal_id ?? null} name={l.name} status={l.status} />}
                {owner && (
                  <details className="rounded-[12px] border border-line px-3 py-1">
                    <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Feed, pick-up and drop-off<span className="sr-only">: {l.name}</span></summary>
                    <TripHorseForm tripId={tripId} rowId={l.rowId} horse={l.details} />
                  </details>
                )}
                {owner && l.removable && l.rowId && (
                  <TripRemove action={removeHorseAction} fields={{ trip: tripId, row: l.rowId }} label={`Remove ${l.name}`} confirmLabel={`Tap again to remove ${l.name}`} />
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {owner && (
        <details className="rounded-[12px] border border-line bg-card px-3 py-1">
          <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Add somebody else&rsquo;s horse</summary>
          <TripHorseForm tripId={tripId} />
        </details>
      )}
    </section>
  );
}
