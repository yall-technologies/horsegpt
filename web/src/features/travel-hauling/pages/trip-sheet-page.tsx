import { notFound } from "next/navigation";
import { PrintButton } from "@/components/producer/print-button";
import { callName, listHorses } from "@/lib/data/care";
import { emergencyContacts, getTrip, latestPapers, listTrailers } from "@/lib/data/travel";
import { longDate } from "@/lib/care-dates";
import { stateName } from "@/lib/travel/states";
import { PlanBackLink } from "../components/plan-back-link";
import { clockWords, daysWords, whenWords } from "../components/trip-format";
import { TripFact } from "../components/trip-summary";
import { rigFacts, rigs } from "../data/rigs";
import { roadsideCard } from "../data/roadside";
import { tripHorses, type TripHorse } from "../data/trip-horses";
import { tripPeople } from "../data/trip-people";
import { getTripPlan } from "../data/trip-plan";
import { tripStops } from "../data/trip-stops";
import { PERSON_ROLES, STOP_REASONS, wordFor } from "../domain/words";

const H = ({ children }: { children: React.ReactNode }) => <h2 className="border-b border-line pb-1 text-[18px]">{children}</h2>;
type Papers = Awaited<ReturnType<typeof latestPapers>>;

function HorseLines({ name, row, papers }: { name: string; row?: TripHorse; papers?: { coggins?: { date: string }; cvi?: { date: string } } }) {
  return (
    <li className="grid gap-0.5 break-inside-avoid">
      <p className="font-bold long-text">{name}{row?.stall ? `, stall ${row.stall}` : ""}</p>
      <TripFact label="Papers" value={papers ? `Coggins ${papers.coggins ? longDate(papers.coggins.date) : "not on file"}, health certificate ${papers.cvi ? longDate(papers.cvi.date) : "not on file"}` : null} />
      <TripFact label="Owner" value={row?.owner_name} />
      <TripFact label="Feed" value={row?.feed_notes} />
      <TripFact label="Care" value={row?.care_notes} />
      <TripFact label="Pick up" value={row ? [row.pickup_place, whenWords(row.pickup_on, row.pickup_time)].filter(Boolean).join(", ") : null} />
      <TripFact label="Drop off" value={row ? [row.dropoff_place, whenWords(row.dropoff_on, row.dropoff_time)].filter(Boolean).join(", ") : null} />
    </li>
  );
}

async function sheetFacts(id: string) {
  const [horses, trailers, plan, rows, people, stops, gear, contacts, card] = await Promise.all([
    listHorses(), listTrailers(), getTripPlan(id), tripHorses(id), tripPeople(id), tripStops(id), rigs(), emergencyContacts(), roadsideCard(),
  ]);
  return { horses, trailers, plan, rows, people, stops, gear, contacts, card };
}

/** One page to print or keep open in the cab: who, what, where, papers, and who to call. */
export async function TripSheetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const trip = await getTrip(id);
  if (!trip) notFound();
  const f = await sheetFacts(id);
  const names = new Map(f.horses.rows.map((h) => [h.id, callName(h)]));
  const [papers, facts]: [Papers, Awaited<ReturnType<typeof rigFacts>>] = await Promise.all([latestPapers(trip.animalIds), rigFacts([trip.trailerId, f.plan?.truckId].filter((x): x is string => Boolean(x)))]);
  const rig = (rigId: string | null | undefined) => {
    const r = f.gear.rows.find((x) => x.id === rigId) ?? f.trailers.rows.find((x) => x.id === rigId);
    return r ? [r.name, facts.get(r.id)?.plate ? `plate ${facts.get(r.id)?.plate}` : null].filter(Boolean).join(", ") : null;
  };
  const failed = [f.horses, f.rows, f.people, f.stops, f.contacts, papers].some((x) => x.failed);
  const typed = f.rows.rows.filter((r) => !r.animal_id || !trip.animalIds.includes(r.animal_id));
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden"><PlanBackLink href={`/travel/trips/${id}`} label="Trip" /><PrintButton /></div>
      {failed && <p role="alert" className="error-box">Part of this sheet didn&rsquo;t load. Reload before you print it.</p>}
      <header className="grid gap-1"><h1 className="long-text">{trip.title}</h1><p>{daysWords(trip.leaveOn, trip.returnOn)}{f.plan?.leaveTime ? `, leaving at ${clockWords(f.plan.leaveTime)}` : ""}</p></header>
      <section className="grid gap-1">
        <H>Route and rig</H>
        <TripFact label="From" value={[f.plan?.fromPlace, stateName(trip.fromState)].filter(Boolean).join(", ")} />
        <TripFact label="To" value={[trip.destination, trip.toStates.map(stateName).join(", ")].filter(Boolean).join(", ")} />
        <TripFact label="Trailer" value={rig(trip.trailerId)} />
        <TripFact label="Truck" value={rig(f.plan?.truckId)} />
        <TripFact label="Notes" value={trip.notes} />
      </section>
      <section className="grid gap-2">
        <H>Horses</H>
        {trip.animalIds.length + typed.length === 0 ? <p>None added.</p> : (
          <ul className="grid gap-3">
            {trip.animalIds.map((a) => <HorseLines key={a} name={names.get(a) ?? "A horse no longer on your list"} row={f.rows.rows.find((r) => r.animal_id === a)} papers={papers.byHorse.get(a) ?? {}} />)}
            {typed.map((r) => <HorseLines key={r.id} name={r.horse_name} row={r} />)}
          </ul>
        )}
      </section>
      {f.stops.rows.length > 0 && (
        <section className="grid gap-2">
          <H>Stops</H>
          <ol className="grid gap-2">
            {f.stops.rows.map((s) => <li key={s.id} className="break-inside-avoid"><p className="font-bold long-text">{s.name} ({wordFor(STOP_REASONS, s.reason)})</p>
              <p className="long-text">{[s.place, whenWords(s.arrive_on, s.arrive_time), s.phone, s.confirmation ? `confirmation ${s.confirmation}` : null, s.notes].filter(Boolean).join(" · ")}</p></li>)}
          </ol>
        </section>
      )}
      {f.people.rows.length > 0 && <section className="grid gap-1"><H>People</H><ul>{f.people.rows.filter((p) => p.status !== "declined").map((p) => <li key={p.id}>{p.name}, {wordFor(PERSON_ROLES, p.role).toLowerCase()}</li>)}</ul></section>}
      <section className="grid gap-1">
        <H>Who to call</H>
        <p>911 if anyone is hurt or in danger.</p>
        <TripFact label="Roadside plan" value={f.card ? [f.card.plan_name, f.card.plan_phone, f.card.plan_number ? `member ${f.card.plan_number}` : null].filter(Boolean).join(", ") : null} />
        {f.contacts.rows.length > 0 ? <ul>{f.contacts.rows.map((c) => <li key={c.id}>{[c.name, c.relation, c.phone].filter(Boolean).join(", ")}</li>)}</ul> : <p>No emergency contacts saved.</p>}
      </section>
    </div>
  );
}
