import Link from "next/link";
import { notFound } from "next/navigation";
import { Checklist } from "@/components/travel/checklist";
import { ConfirmButton } from "@core/ui/confirm-button";
import { ButtonLink, Icon, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { deleteTripAction } from "@/app/(app)/travel/actions";
import { callName, listHorses } from "@/lib/data/care";
import { getTrip, listStops, listTrailers, tripCalendarEvent, type Trip } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import { DriveCard } from "../components/drive-card";
import { PackingPick } from "../components/packing-pick";
import { PapersSection } from "../components/papers-section";
import { daysWords } from "../components/trip-format";
import { TripHorses, type HorseLine } from "../components/trip-horses";
import { TripPeople } from "../components/trip-people";
import { TripRoad } from "../components/trip-road";
import { TripStopList } from "../components/trip-stops";
import { TripSummary } from "../components/trip-summary";
import { rigs } from "../data/rigs";
import { savedStops } from "../data/stop-extras";
import { tripHorses, type TripHorse } from "../data/trip-horses";
import { tripPeople, tripUpdates } from "../data/trip-people";
import { getTripPlan, sharedTrip } from "../data/trip-plan";
import { tripStops } from "../data/trip-stops";
import { isUuid } from "../domain/form";
import { SharedTripView } from "./shared-trip";

/** The trip's own horses and the horse lines saved for it, as one list. */
function horseLines(trip: Trip, rows: TripHorse[], names: Map<string, string>): HorseLine[] {
  const line = (r: TripHorse): HorseLine => ({
    key: r.id, rowId: r.id, name: (r.animal_id && names.get(r.animal_id)) || r.horse_name, status: r.status, details: r,
    fromBoard: Boolean(r.request_id), removable: !r.animal_id || !trip.animalIds.includes(r.animal_id),
  });
  const own = trip.animalIds.map((a): HorseLine => {
    const row = rows.find((r) => r.animal_id === a);
    if (row) return line(row);
    const name = names.get(a) ?? "A horse no longer on your list";
    return { key: a, rowId: null, name, status: names.has(a) ? "listed" : null, details: { animal_id: a, horse_name: name } };
  });
  return [...own, ...rows.filter((r) => !r.animal_id || !trip.animalIds.includes(r.animal_id)).map(line)];
}

export async function TripPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const trip = await getTrip(id);
  if (!trip) {
    const shared = isUuid(id) ? await sharedTrip(id) : null;
    if (!shared) notFound();
    return <SharedTripView trip={shared} />;
  }
  const [horses, trailers, onCalendar, plan, rows, people, updates, stops, gear, listed, kept, sharing, tz] = await Promise.all([
    listHorses(), listTrailers(), tripCalendarEvent(trip.id), getTripPlan(trip.id), tripHorses(trip.id), tripPeople(trip.id), tripUpdates(trip.id),
    tripStops(trip.id), rigs(), listStops({ status: ["listed"] }), savedStops(), readLiveFlag("trip_sharing"), getTz(),
  ]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const states = [...trip.toStates, trip.fromState];
  const choices = listed.rows.filter((s) => kept.has(s.id) || states.includes(s.state))
    .sort((a, b) => Number(kept.has(b.id)) - Number(kept.has(a.id)))
    .map((s) => ({ id: s.id, label: `${kept.has(s.id) ? "Saved: " : ""}${s.name}, ${[s.city, s.state].filter(Boolean).join(", ")}` }));
  const state = trip.toStates[0] ?? trip.fromState;
  const sub = [daysWords(trip.leaveOn, trip.returnOn), trip.fromState ? `from ${stateName(trip.fromState)}` : null,
    trip.toStates.length ? `to ${trip.toStates.map(stateName).join(", ")}` : null].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto grid max-w-[880px] gap-6">
      <div><Link href="/travel" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Travel</Link></div>
      {isNew && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Trip saved. Your packing list is ready below.</p>}
      <PageHeader title={trip.title} sub={sub} />
      <div className="flex flex-wrap gap-2">
        <ButtonLink size="sm" icon="pencil" href={`/travel/trips/${trip.id}/edit`}>Edit trip</ButtonLink>
        <ButtonLink size="sm" icon="file" href={`/travel/trips/${trip.id}/sheet`}>Haul sheet</ButtonLink>
        <ButtonLink size="sm" icon="copy" href={`/travel/trips/new?copy=${trip.id}`}>Plan this again</ButtonLink>
      </div>

      <TripSummary trip={trip} plan={plan} onCalendar={Boolean(onCalendar)}
        horses={trip.animalIds.length ? trip.animalIds.map((a) => names.get(a) ?? "A horse no longer on your list").join(", ") : "None picked"}
        trailer={trailers.rows.find((t) => t.id === trip.trailerId)?.name ?? "None picked"}
        truck={gear.rows.find((g) => g.id === plan?.truckId)?.name ?? null} />
      {plan && <DriveCard trip={trip} plan={plan} stops={stops.rows} />}
      <TripRoad tripId={trip.id} roadStatus={plan?.roadStatus ?? "planned"} updates={updates.rows} failed={updates.failed} tz={tz} canAct barnTrip={Boolean(plan?.barnId)} />
      <TripHorses tripId={trip.id} lines={horseLines(trip, rows.rows, names)} failed={rows.failed || horses.failed} owner hand />
      <TripPeople tripId={trip.id} failed={people.failed} owner sharing={sharing}
        people={people.rows.map((p) => ({ id: p.id, name: p.name, role: p.role, status: p.status, until: p.share_until }))} />
      <TripStopList tripId={trip.id} stops={stops.rows} failed={stops.failed} hand
        edit={{ rows: stops.rows, choices, findHref: `/travel/stops?${state ? `state=${state}&` : ""}trip=${trip.id}` }} />
      <PapersSection trip={trip} />
      <Checklist tripId={trip.id} items={trip.checklist} />
      <PackingPick tripId={trip.id} />

      <form action={deleteTripAction} className="border-t border-line pt-4">
        <input type="hidden" name="trip" value={trip.id} />
        <ConfirmButton label="Delete trip" confirmLabel="Tap again to delete this trip" className="btn btn-danger min-h-12" />
      </form>
    </div>
  );
}
