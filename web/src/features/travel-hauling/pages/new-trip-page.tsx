import { TzCookie } from "@/components/care/tz-cookie";
import { todayIn } from "@/lib/care-dates";
import { getTrip } from "@/lib/data/travel";
import { getTz } from "@core/config/tz";
import { PageHeader } from "@core/ui";
import { PlanBackLink } from "../components/plan-back-link";
import { planChoices } from "../components/plan-choices";
import type { PlanInitial } from "../components/plan-initial";
import { planInitialFrom } from "../components/plan-initial-from";
import { PlanTripForm } from "../components/plan-trip-form";
import { packingLists } from "../data/packing-lists";
import { getTripPlan } from "../data/trip-plan";
import { eventForTrip } from "../services/event-for-trip";

async function startFrom(copy: string | undefined, event: string | undefined, today: string): Promise<PlanInitial> {
  if (copy) {
    const [trip, plan] = await Promise.all([getTrip(copy), getTripPlan(copy)]);
    if (trip) return { ...planInitialFrom(trip, plan), copyId: trip.id, leaveOn: undefined, returnOn: null };
  }
  const e = event ? await eventForTrip(event) : null;
  if (!e) return {};
  const upcoming = e.startsOn >= today;
  return {
    eventId: e.id, title: e.title, purpose: "show", destination: e.destination, toStates: e.state ? [e.state] : [],
    leaveOn: upcoming ? e.startsOn : undefined, returnOn: upcoming && e.endsOn && e.endsOn > e.startsOn ? e.endsOn : null,
  };
}

export async function NewTripPage({ searchParams }: { searchParams: Promise<{ copy?: string; event?: string }> }) {
  const [{ copy, event }, tz] = await Promise.all([searchParams, getTz()]);
  const today = todayIn(tz);
  const [choices, lists, initial] = await Promise.all([planChoices(), packingLists(), startFrom(copy, event, today)]);
  return (
    <div className="mx-auto grid max-w-[720px] gap-2">
      <TzCookie current={tz} />
      <PlanBackLink href="/travel" label="Travel" />
      <PageHeader title="Plan a trip" sub="You get a packing list and a papers check for each horse. You can change the list after." />
      {lists.failed && <p role="alert" className="error-box">Your saved packing lists didn&rsquo;t load. Reload the page to pick one.</p>}
      <PlanTripForm initial={initial} today={today} lists={lists.rows.map((l) => ({ id: l.id, name: l.name }))} {...choices} />
    </div>
  );
}
