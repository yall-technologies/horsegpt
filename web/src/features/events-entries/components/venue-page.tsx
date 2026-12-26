import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTz } from "@core/config/tz";
import { liveNumbers } from "@core/policy/live";
import { readLiveFlag } from "@core/policy/live-flag";
import { ButtonLink, buttonClass } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { Field, Select, TextArea } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { todayIn } from "@/lib/care-dates";
import { osmLink } from "@/lib/events-core";
import { STARS_MOST } from "../config/finder";
import { dropReviewAction } from "../actions/drop-review";
import { reviewAction } from "../actions/review";
import { plusDays } from "../domain/days";
import { findEvents } from "../data/find";
import { timesAt, venueBySlug, venueReviews, type Review } from "../data/venues";
import { EventCards } from "./event-card";
import { linkClass, Section } from "./section";

export const venueMetadata: Metadata = { title: "Arena" };
const STARS = Array.from({ length: STARS_MOST }, (_, i) => STARS_MOST - i);
const TENTH = 10;
const starWords = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;
const average = (rows: number[]) => (rows.length ? Math.round((rows.reduce((a, b) => a + b, 0) / rows.length) * TENTH) / TENTH : null);

export async function VenuePage({ params }: { params: Promise<{ venue: string }> }) {
  const { venue: slug } = await params;
  const { venue: v, failed } = await venueBySlug(slug);
  if (failed) return <ErrorState title="This arena can't be read right now" body="Try again in a minute." />;
  if (!v) notFound();
  const today = todayIn(await getTz());
  const [ahead, before, on, reviews, times, n] = await Promise.all([findEvents({ venue: v.id, from: today }), findEvents({ venue: v.id, to: plusDays(today, -1) }), readLiveFlag("event_reviews"), venueReviews(v.id), timesAt(v.id), liveNumbers(["event_reviews_min_entries"])]);
  const stars = average(reviews.rows.map((r) => r.stars)), ground = average(reviews.rows.flatMap((r) => r.ground ?? []));
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[1000px] gap-6">
      <div>
        <Link href="/events/venues" className={linkClass}>Arenas</Link>
        <h1 className="long-text">{v.name}</h1>
        <p className="text-muted">{[v.address, v.city, v.state].filter(Boolean).join(", ")}</p>
        {on && stars !== null && <p className="num"><strong>{stars}</strong> of 5 from {reviews.rows.length} {reviews.rows.length === 1 ? "member" : "members"}{ground !== null ? ` · ground ${ground} of 5` : ""}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {v.lat != null && v.lng != null && <a href={osmLink(Number(v.lat), Number(v.lng))} target="_blank" rel="noopener noreferrer" className={buttonClass("secondary", "sm")}><Icon name="pin" />Open map</a>}
          <ButtonLink href="/travel/haul" variant="secondary" size="sm">Hauling board</ButtonLink>
        </div>
      </div>
      {ahead.rows.length ? <EventCards id="va-h" title="Coming up here" rows={ahead.rows} now={now} /> : <p className="text-muted">Nothing coming up here that we know of.</p>}
      {on && (
        <Section id="reviews" title="What members say" sub="Only people with an entry here can write one.">
          {reviews.rows.map((r) => <ReviewRow key={r.id} r={r} slug={v.slug} />)}
          {times >= n.event_reviews_min_entries ? <ReviewForm venue={v.id} slug={v.slug} mine={reviews.rows.find((r) => r.mine)} /> : !reviews.rows.length && <p>No reviews yet.</p>}
        </Section>
      )}
      <EventCards id="vb-h" title="Held here before" rows={before.rows.toReversed()} now={now} />
    </div>
  );
}
const ReviewRow = ({ r, slug }: { r: Review; slug: string }) => (
  <div className="grid gap-1 rounded-[14px] border border-line bg-card p-4">
    <p className="font-semibold">{starWords(r.stars)}{r.ground ? ` · ground ${r.ground} of 5` : ""}</p>
    {r.body && <p className="whitespace-pre-line long-text">{r.body}</p>}
    <p className="text-[14.5px] text-muted">{r.mine ? "You" : r.name}</p>
    {r.mine && <EventForm action={dropReviewAction} hidden={{ slug, id: r.id }} inline size="sm" variant="ghost" submit="Delete my review" />}
  </div>
);
const ReviewForm = ({ venue, slug, mine }: { venue: string; slug: string; mine?: Review }) => (
  <EventForm action={reviewAction} hidden={{ slug, venue }} submit={mine ? "Change my review" : "Post review"} variant="secondary">
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="Overall" htmlFor="rv-stars"><Select id="rv-stars" name="stars" defaultValue={mine?.stars ?? ""}><option value="" disabled>Pick stars</option>{STARS.map((s) => <option key={s} value={s}>{starWords(s)}</option>)}</Select></Field>
      <Field label="The ground (optional)" htmlFor="rv-ground"><Select id="rv-ground" name="ground" defaultValue={mine?.ground ?? ""}><option value="">Not rated</option>{STARS.map((s) => <option key={s} value={s}>{starWords(s)}</option>)}</Select></Field>
    </div>
    <Field label="What should people know? (optional)" htmlFor="rv-body"><TextArea id="rv-body" name="body" maxLength={1000} defaultValue={mine?.body ?? ""} placeholder="Stalls, parking, the pen, the ground after rain" /></Field>
  </EventForm>
);
