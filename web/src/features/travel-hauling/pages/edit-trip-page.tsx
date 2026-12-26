import { notFound } from "next/navigation";
import { TzCookie } from "@/components/care/tz-cookie";
import { todayIn } from "@/lib/care-dates";
import { getTrip } from "@/lib/data/travel";
import { getTz } from "@core/config/tz";
import { PageHeader } from "@core/ui";
import { PlanBackLink } from "../components/plan-back-link";
import { planChoices } from "../components/plan-choices";
import { planInitialFrom } from "../components/plan-initial-from";
import { PlanTripForm } from "../components/plan-trip-form";
import { getTripPlan } from "../data/trip-plan";

export async function EditTripPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ partial?: string }> }) {
  const [{ id }, query, tz] = await Promise.all([params, searchParams, getTz()]);
  const trip = await getTrip(id);
  if (!trip) notFound();
  const [plan, choices] = await Promise.all([getTripPlan(trip.id), planChoices()]);
  if (!plan) notFound();
  return (
    <div className="mx-auto grid max-w-[720px] gap-2">
      <TzCookie current={tz} />
      <PlanBackLink href={`/travel/trips/${trip.id}`} label="Back to the trip" />
      <PageHeader title="Edit trip" sub={trip.title} />
      {query?.partial && <p role="alert" className="error-box">Your trip is saved, but the route and purpose didn&rsquo;t. Check them and tap Save changes.</p>}
      <PlanTripForm initial={{ ...planInitialFrom(trip, plan), tripId: trip.id }} today={todayIn(tz)} {...choices} />
    </div>
  );
}
