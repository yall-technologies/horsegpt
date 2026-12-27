import { Card } from "@core/ui";
import { liveNumbers } from "@core/policy/live";
import type { Trip } from "@/lib/data/travel";
import { rigFacts } from "../data/rigs";
import { routePace } from "../data/settings";
import type { TripPlan } from "../data/trip-plan";
import type { TripStop } from "../data/trip-stops";
import { money } from "../domain/form";
import { fuelCents, guessMiles, hoursWords, planDrive } from "../domain/route";
import { LoadCheck } from "./load-check";
import { RouteWeather, type RoutePoint } from "./route-weather";
import { TripFact } from "./trip-summary";

const at = (lat: number | null, lng: number | null) => (lat === null || lng === null ? null : { lat, lng });

/** The drive: miles, hours, rest stops, fuel, whether the load fits the rig, and the weather on the day. */
export async function DriveCard({ trip, plan, stops }: { trip: Trip; plan: TripPlan; stops: TripStop[] }) {
  const rigIds = [trip.trailerId, plan.truckId].filter((x): x is string => Boolean(x));
  const [pace, facts, live] = await Promise.all([routePace(), rigFacts(rigIds), liveNumbers(["weather_days"])]);
  const from = at(plan.fromLat, plan.fromLng), to = at(plan.toLat, plan.toLng);
  const guessed = plan.miles === null ? guessMiles([from, ...stops.map((s) => at(s.lat, s.lng)), to], pace.roadPercent) : null;
  const miles = plan.miles ?? (from && to ? guessed : null);
  const drive = miles ? planDrive(miles, pace) : null;
  const fuel = miles && plan.fuelMpg && plan.fuelPriceCents ? fuelCents(miles, plan.fuelMpg, plan.fuelPriceCents) : null;
  const trailer = trip.trailerId ? facts.get(trip.trailerId) : undefined;
  const points: RoutePoint[] = [
    ...(from ? [{ name: plan.fromPlace || "Where you leave from", day: trip.leaveOn, ...from }] : []),
    ...stops.flatMap((s) => (s.lat === null || s.lng === null ? [] : [{ name: s.name, day: s.arrive_on ?? trip.leaveOn, lat: s.lat, lng: s.lng }])),
    ...(to ? [{ name: trip.destination || "Where you're going", day: trip.leaveOn, ...to }] : []),
  ];
  return (
    <section aria-labelledby="drive-h" className="grid gap-3">
      <h2 id="drive-h" className="text-[20px]">The drive</h2>
      <Card className="grid gap-2">
        {drive ? (
          <>
            <TripFact label={plan.miles === null ? "About how far, one way" : "Miles, one way"} value={drive.miles.toLocaleString("en-US")} />
            <TripFact label="Behind the wheel" value={`about ${hoursWords(drive.driveHours)}`} />
            {drive.restStops > 0 && <TripFact label="Rest stops" value={`${drive.restStops}, one every ${pace.restHours} hours for ${pace.restMinutes} minutes. Offer water each time.`} />}
            {drive.restStops > 0 && <TripFact label="With stops" value={`about ${hoursWords(drive.totalHours)}`} />}
            <TripFact label="Fuel, one way" value={fuel === null ? null : `about ${money(fuel)}`} />
            {drive.tooLong && <p role="note" className="rounded-[12px] border border-gold-line bg-gold-soft p-3 font-semibold">That&rsquo;s more than {pace.dayHours} hours of driving. Plan a night where the horses come off the trailer.</p>}
            {plan.miles === null && <p className="text-[14.5px] text-muted">A guess from the straight line between places at {pace.speedMph} miles an hour. Type the real miles with Edit trip.</p>}
          </>
        ) : <p className="text-muted">Add where you leave from and where you&rsquo;re going, or the miles, with Edit trip to see hours, rest stops and fuel.</p>}
      </Card>
      {points.length > 0 && <RouteWeather points={points} days={live.weather_days} />}
      {trip.trailerId && (
        <LoadCheck horses={trip.animalIds.length} emptyLb={trailer?.empty_lb ?? null} maxLb={trailer?.max_lb ?? null}
          towLb={plan.truckId ? facts.get(plan.truckId)?.tow_lb ?? null : null} trailerId={trip.trailerId} />
      )}
    </section>
  );
}
