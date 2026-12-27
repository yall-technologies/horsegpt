import { notFound } from "next/navigation";
import { StopList } from "@/components/travel/stops";
import { Card, EmptyState, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { readLiveFlag } from "@core/policy/live-flag";
import { getMe } from "@core/supabase/server";
import { longDate, todayIn } from "@/lib/care-dates";
import { listStops, listTrips, stopStats } from "@/lib/data/travel";
import { stateName } from "@/lib/travel/states";
import { dropStopReviewAction } from "../actions/drop-stop-review";
import { PlanBackLink } from "../components/plan-back-link";
import { ReviewList } from "../components/review-list";
import { StopFixForm, StopReviewForm, StopToTripForm } from "../components/stop-forms";
import { StopKeep } from "../components/stop-keep";
import { TripRemove } from "../components/trip-remove";
import { stopReviews, type Review } from "../data/reviews";
import { savedStops } from "../data/stop-extras";
import { isUuid } from "../domain/form";

export async function StopPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ trip?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const stop = (await listStops()).rows.find((s) => s.id === id);
  if (!stop) notFound();
  const [me, tz, reviews, kept, trips, stats, open] = await Promise.all([getMe(), getTz(), stopReviews(id), savedStops(), listTrips(), stopStats([id]), readLiveFlag("stop_reviews")]);
  const today = todayIn(tz);
  const choices = trips.rows.filter((t) => (t.returnOn ?? t.leaveOn) >= today).map((t) => ({ id: t.id, label: `${t.title}, ${longDate(t.leaveOn)}` }));
  const mine = reviews.rows.find((r) => r.mine);
  const remove = (r: Review) => (r.mine || me?.isAdmin ? <TripRemove action={dropStopReviewAction} fields={{ review: r.id, stop: id }} label={r.mine ? "Delete my review" : "Hide this review"} confirmLabel="Tap again to do it" /> : null);
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <PlanBackLink href={`/travel/stops?state=${stop.state}${sp.trip ? `&trip=${sp.trip}` : ""}`} label="Places to stop" />
      <PageHeader title={stop.name} sub={[stop.city, stateName(stop.state)].filter(Boolean).join(", ")} />
      <StopList stops={[stop]} stats={Object.fromEntries(stats)} today={today} />
      <StopKeep stopId={id} kept={kept.has(id)} />
      {stop.status === "listed" && choices.length > 0 && <Card><StopToTripForm stopId={id} trips={choices} picked={choices.some((c) => c.id === sp.trip) ? sp.trip : undefined} /></Card>}
      <section aria-labelledby="rev-h" className="grid gap-3">
        <h2 id="rev-h" className="text-[20px]">Reviews</h2>
        {reviews.failed ? <p role="alert" className="error-box">The reviews didn&rsquo;t load. Reload the page.</p>
          : reviews.rows.length === 0 ? <EmptyState icon="star" title="No reviews yet" body="Stayed here? Tell other members what to expect." /> : <ReviewList reviews={reviews.rows} tz={tz} action={remove} />}
        {open && <Card className="grid gap-3"><h3 className="text-[17px]">{mine ? "Change your review" : "Write a review"}</h3><StopReviewForm key={mine ? mine.id : "new"} stopId={id} mine={mine} /></Card>}
      </section>
      {open && <StopFixForm stopId={id} />}
    </div>
  );
}
