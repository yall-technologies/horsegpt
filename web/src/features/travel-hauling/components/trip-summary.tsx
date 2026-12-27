import Link from "next/link";
import { ActionButton } from "@/components/travel/action-button";
import { Card, Icon } from "@core/ui";
import { tripCalendarAction } from "@/app/(app)/travel/actions";
import { longDate } from "@/lib/care-dates";
import type { Trip } from "@/lib/data/travel";
import type { TripPlan } from "../data/trip-plan";
import { PURPOSES, TRANSPORT, wordFor } from "../domain/words";
import { clockWords } from "./trip-format";

export function TripFact({ label, value }: { label: string; value: string | null | undefined }) {
  return value ? <p className="long-text whitespace-pre-line"><span className="font-semibold">{label}:</span> {value}</p> : null;
}

export function TripSummary({ trip, plan, horses, trailer, truck, onCalendar }: {
  trip: Trip; plan: TripPlan | null; horses: string; trailer: string; truck: string | null; onCalendar: boolean;
}) {
  return (
    <Card className="grid gap-2">
      <TripFact label="Going to" value={trip.destination} />
      <TripFact label="Purpose" value={wordFor(PURPOSES, plan?.purpose)} />
      <TripFact label="How they're going" value={wordFor(TRANSPORT, plan?.transport)} />
      <TripFact label="Leave time" value={plan?.leaveTime ? clockWords(plan.leaveTime) : null} />
      <TripFact label="Horses" value={horses} />
      <TripFact label="Trailer" value={trailer} />
      <TripFact label="Truck" value={truck} />
      <TripFact label="Notes" value={trip.notes} />
      <div className="mt-2">
        {onCalendar ? (
          <p role="status" className="flex items-start gap-2"><Icon name="calendar" size={18} className="mt-1 shrink-0 text-teal" /><span className="long-text min-w-0">On your calendar: leave for {trip.title}, {longDate(trip.leaveOn)}. <Link href="/calendar">Open calendar</Link></span></p>
        ) : (
          <ActionButton action={tripCalendarAction} hidden={{ trip: trip.id }} label="Put leave day on my calendar" busy="Adding…" icon="calendar" />
        )}
      </div>
    </Card>
  );
}
