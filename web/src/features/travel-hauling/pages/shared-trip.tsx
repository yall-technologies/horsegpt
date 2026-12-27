import Link from "next/link";
import { Card, Icon, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { stateName } from "@/lib/travel/states";
import { dropPersonAction } from "../actions/drop-person";
import { TripAnswer } from "../components/trip-answer";
import { clockWords, daysWords } from "../components/trip-format";
import { TripHorses, type HorseLine } from "../components/trip-horses";
import { TripPeople } from "../components/trip-people";
import { TripRemove } from "../components/trip-remove";
import { TripRoad } from "../components/trip-road";
import { TripStopList } from "../components/trip-stops";
import { TripFact } from "../components/trip-summary";
import { tripUpdates } from "../data/trip-people";
import type { SharedTrip } from "../data/trip-plan";
import { PERSON_ROLES, PURPOSES, ROAD_STATUS, wordFor } from "../domain/words";

function horseLines(t: SharedTrip): HorseLine[] {
  return [
    ...(t.horses ?? []).map((h): HorseLine => ({ key: h.id, rowId: h.id, name: h.name, status: h.status, details: h })),
    ...(t.other_horses ?? []).map((h): HorseLine => ({ key: h.id, rowId: null, name: h.name, status: "listed", details: { animal_id: h.id } })),
  ];
}

/** A trip somebody else planned, showing only what the database gave this member. */
export async function SharedTripView({ trip }: { trip: SharedTrip }) {
  const accepted = trip.status === "accepted";
  const [updates, tz] = accepted ? await Promise.all([tripUpdates(trip.id), getTz()]) : [null, ""];
  const role = wordFor(PERSON_ROLES, trip.role);
  return (
    <div className="mx-auto grid max-w-[880px] gap-6">
      <div><Link href="/travel" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Travel</Link></div>
      <PageHeader title={trip.title} sub={`${trip.owner_name}'s trip · ${daysWords(trip.leave_on, trip.return_on)}`} />
      <Card className="grid gap-2">
        {!accepted && <p className="long-text">{trip.owner_name} asked you along. You&rsquo;d be down as: <strong>{role}</strong>.</p>}
        {accepted && <TripFact label="You're down as" value={role} />}
        <TripFact label="Days" value={daysWords(trip.leave_on, trip.return_on)} />
        {accepted && (
          <>
            <TripFact label="Right now" value={wordFor(ROAD_STATUS, trip.road_status)} />
            <TripFact label="Leave time" value={trip.leave_time ? clockWords(trip.leave_time) : null} />
            <TripFact label="Leaving from" value={[trip.from_place, stateName(trip.from_state)].filter(Boolean).join(", ")} />
            <TripFact label="Going to" value={[trip.destination, trip.to_states.map(stateName).join(", ")].filter(Boolean).join(", ")} />
            <TripFact label="Purpose" value={wordFor(PURPOSES, trip.purpose)} />
            <TripFact label="Rig" value={trip.rig} />
            <TripFact label="Notes" value={trip.notes} />
          </>
        )}
        {!accepted && <TripAnswer tripId={trip.id} />}
      </Card>
      {updates && (
        <>
          <TripRoad tripId={trip.id} roadStatus={trip.road_status} updates={updates.rows} failed={updates.failed} tz={tz} canAct={trip.hand} />
          <TripHorses tripId={trip.id} lines={horseLines(trip)} failed={false} owner={false} hand={trip.hand} />
          <TripPeople tripId={trip.id} failed={false} owner={false} sharing={false} people={(trip.people ?? []).map((p, i) => ({ id: String(i), ...p }))} />
          <TripStopList tripId={trip.id} stops={trip.stops ?? []} failed={false} hand={trip.hand} />
          <div className="border-t border-line pt-4">
            <TripRemove action={dropPersonAction} fields={{ trip: trip.id, person: trip.person_id, leave: "1" }} label="Leave this trip" confirmLabel="Tap again to leave this trip" />
          </div>
        </>
      )}
    </div>
  );
}
