import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/travel/action-button";
import { Checklist } from "@/components/travel/checklist";
import { PaperForm } from "@/components/travel/paper-form";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Badge, Card, Icon, PageHeader } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { callName, listHorses } from "@/lib/data/care";
import { getTrip, latestPapers, listTrailers, tripCalendarEvent, type Paper } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import { COGGINS_WHY } from "@features/uploads-documents";
import { APHIS_STATE_RULES_URL, COGGINS_MONTHS, paperStatus } from "@/lib/travel/trip";
import { deleteTripAction, tripCalendarAction } from "../../actions";

export const metadata: Metadata = { title: "Trip" };

function PaperLine({ label, paper, leaveOn, months }: { label: string; paper?: Paper; leaveOn: string; months: number | null }) {
  const st = months === null ? (paper ? "ok" : "missing") : paperStatus(paper?.date ?? null, leaveOn, months);
  const not = paper?.answer === "positive" ? "positive" : paper?.answer === "none" && st === "ok" ? "none" : null;
  if (not) {
    return (
      <li className="grid gap-1">
        <span className="flex flex-wrap items-center gap-2"><span className="font-semibold">{label}:</span>
          <Badge tone={not === "positive" ? "danger" : "warn"}><Icon name="alert" size={14} />{not === "positive" ? "Positive" : "No negative result"} ({longDate(paper!.date)})</Badge></span>
        <span>{COGGINS_WHY[not]}</span>
        {not === "none" && <Link href={`/health/coggins?horse=${paper!.animalId}`} className="inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4">Add the Coggins result</Link>}
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="font-semibold">{label}:</span>
      {st === "ok" && <Badge tone="ok"><Icon name="check" size={14} />{paper ? `dated ${longDate(paper.date)}` : "on file"}</Badge>}
      {st === "old" && <Badge tone="danger"><Icon name="alert" size={14} />Older than {months} months ({longDate(paper!.date)})</Badge>}
      {st === "missing" && <Badge tone="warn"><Icon name="alert" size={14} />None on file</Badge>}
    </li>
  );
}

export default async function TripPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const trip = await getTrip(id);
  if (!trip) notFound();
  const [horses, trailers, papers, onCalendar] = await Promise.all([listHorses(), listTrailers(), latestPapers(trip.animalIds), tripCalendarEvent(trip.id)]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const trailer = trailers.rows.find((t) => t.id === trip.trailerId);
  const crossesState = trip.toStates.some((s) => s !== trip.fromState);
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
        <Card tone="cream" className="grid gap-2">
          {crossesState || trip.toStates.length ? (
            <>
              <p>For travel across state lines, the general US rule is:</p>
              <ul className="ml-5 list-disc space-y-1">
                <li>A <strong>negative Coggins test</strong> (for equine infectious anemia), usually within the last {COGGINS_MONTHS} months. Some states ask for 6 months.</li>
                <li>A <strong>Certificate of Veterinary Inspection</strong> (health certificate, CVI) from your vet, usually dated within 30 days before you travel.</li>
              </ul>
            </>
          ) : (
            <p>Pick the states you&rsquo;re going to and we&rsquo;ll show the general rule. Shows and events often ask for a current Coggins even inside your own state.</p>
          )}
          <p>Each state sets its own rules and they change. Check every state you&rsquo;ll drive into before you go: <a href={APHIS_STATE_RULES_URL} target="_blank" rel="noopener noreferrer">USDA APHIS: state rules for moving animals between states<span className="sr-only"> (opens in a new tab)</span></a>.</p>
          {trip.toStates.length > 0 && <p className="text-[15px] text-muted">States on this trip: {trip.toStates.map(stateName).join(", ")}.</p>}
        </Card>
        {trip.animalIds.length > 0 && (
          <ul className="grid gap-3 md:grid-cols-2">
            {trip.animalIds.map((a) => {
              const p = papers.byHorse.get(a) ?? {};
              return (
                <li key={a}>
                  <Card className="grid gap-2">
                    <p className="font-bold long-text">{names.get(a) ?? "Horse"}</p>
                    <ul className="grid gap-1.5">
                      <PaperLine label="Coggins" paper={p.coggins} leaveOn={trip.leaveOn} months={COGGINS_MONTHS} />
                      {crossesState && <PaperLine label="Health certificate" paper={p.cvi} leaveOn={trip.leaveOn} months={1} />}
                    </ul>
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
