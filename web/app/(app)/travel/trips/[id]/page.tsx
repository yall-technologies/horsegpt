import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/travel/action-button";
import { Checklist } from "@/components/travel/checklist";
import { PaperForm } from "@/components/travel/paper-form";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Card, Icon, PageHeader } from "@core/ui";
import { tripPapers } from "@features/horse-health/server";
import { longDate } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTrip, listTrailers, tripCalendarEvent } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import { deleteTripAction, tripCalendarAction } from "../../actions";

export const metadata: Metadata = { title: "Trip" };

export default async function TripPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const trip = await getTrip(id);
  if (!trip) notFound();
  const [horses, trailers, papers, onCalendar] = await Promise.all([listHorses(), listTrailers(), tripPapers(trip.animalIds, { on: trip.leaveOn, from: trip.fromState, to: trip.toStates }), tripCalendarEvent(trip.id)]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const trailer = trailers.rows.find((t) => t.id === trip.trailerId);
  const sub = [`${longDate(trip.leaveOn)}${trip.returnOn ? ` to ${longDate(trip.returnOn)}` : ""}`,
    trip.fromState ? `from ${stateName(trip.fromState)}` : null,
    trip.toStates.length ? `to ${trip.toStates.map(stateName).join(", ")}` : null].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto grid max-w-[880px] gap-6">
      <div><Link href="/travel" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Travel</Link></div>
      {isNew && <p role="status" className="rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2">Trip saved. Your packing list is ready below.</p>}
      <PageHeader title={trip.title} sub={sub} />

      <Card className="grid gap-2">
        {trip.destination && <p><span className="font-semibold">Going to:</span> <span className="long-text">{trip.destination}</span></p>}
        <p><span className="font-semibold">Horses:</span> {trip.animalIds.length ? trip.animalIds.map((a) => names.get(a) ?? "A horse no longer on your list").join(", ") : "None picked"}</p>
        <p><span className="font-semibold">Trailer:</span> {trailer?.name ?? "None picked"}</p>
        {trip.notes && <p className="long-text whitespace-pre-line"><span className="font-semibold">Notes:</span> {trip.notes}</p>}
        <div className="mt-2">
          {onCalendar ? (
            <p role="status" className="flex flex-wrap items-center gap-x-2"><Icon name="calendar" size={18} className="text-teal" />On your calendar: leave for {trip.title}, {longDate(trip.leaveOn)}. <Link href="/calendar">Open calendar</Link></p>
          ) : (
            <ActionButton action={tripCalendarAction} hidden={{ trip: trip.id }} label="Put leave day on my calendar" busy="Adding…" icon="calendar" />
          )}
        </div>
      </Card>

      <section aria-labelledby="papers-h" className="grid gap-3">
        <h2 id="papers-h" className="text-[20px]">Papers needed</h2>
        {papers.rules ?? <p>Pick the states you&rsquo;re going to and we&rsquo;ll check each horse against their rules. Shows and events often ask for a current Coggins even inside your own state.</p>}
        {trip.animalIds.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-2">
            {trip.animalIds.map((a) => {
              return (
                <li key={a}>
                  <Card className="grid gap-2">
                    <p className="font-bold long-text">{names.get(a) ?? "Horse"}</p>
                    {papers.lines(a)}
                    <PaperForm tripId={trip.id} horseId={a} horseName={names.get(a) ?? "this horse"} />
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
        {papers.failed && <p role="alert" className="error-box">The horses&rsquo; papers didn&rsquo;t load. Reload the page to check them.</p>}
      </section>

      <Checklist tripId={trip.id} items={trip.checklist} />

      <form action={deleteTripAction} className="border-t border-line pt-4">
        <input type="hidden" name="trip" value={trip.id} />
        <ConfirmButton label="Delete trip" confirmLabel="Tap again to delete this trip" className="btn btn-danger min-h-12" />
      </form>
    </div>
  );
}
