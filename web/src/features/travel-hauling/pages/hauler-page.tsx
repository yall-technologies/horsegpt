import { notFound } from "next/navigation";
import { Card, EmptyState, PageHeader } from "@core/ui";
import { getTz } from "@core/config/tz";
import { getMe } from "@core/supabase/server";
import { todayIn } from "@/lib/care-dates";
import { listHaulPosts } from "@/lib/data/travel";
import { dropHaulReviewAction } from "../actions/drop-haul-review";
import { haulRecordWords } from "../components/haul-words";
import { HaulerBadge } from "../components/hauler-badge";
import { PlanBackLink } from "../components/plan-back-link";
import { ReviewActions } from "../components/review-actions";
import { ReviewList } from "../components/review-list";
import { StarsShow } from "../components/stars";
import { memberName } from "../data/member-name";
import { haulRecords, haulReviewsOf, type Review } from "../data/reviews";
import { isUuid } from "../domain/form";
import { haulerRecords } from "../server/hauler-records";

/** What the board knows about one member: the federal record they proved, hauls done here and what people said. */
export async function HaulerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const tz = await getTz();
  const [me, name, records, reviews, checked, posts] = await Promise.all([getMe(), memberName(id), haulRecords([id]), haulReviewsOf(id), haulerRecords([id]), listHaulPosts({ onOrAfter: todayIn(tz) })]);
  const record = records.get(id);
  if (!name || !record) notFound(); // not a member, or one of the two blocked the other
  const under = (r: Review) => <ReviewActions r={r} kind="haul" staff={Boolean(me?.isAdmin)} drop={dropHaulReviewAction} fields={{ hauler: id }} />;
  const open = posts.rows.filter((p) => p.authorId === id).length;
  return (
    <div className="mx-auto grid max-w-[760px] gap-5">
      <PlanBackLink href="/travel/haul" label="Hauling board" />
      <PageHeader title={name} sub={open ? `${open} open ${open === 1 ? "post" : "posts"} on the hauling board` : "On the hauling board"} />
      <Card className="grid gap-2">
        {record.stars !== null && <StarsShow stars={record.stars} />}
        <p>{haulRecordWords(record)}</p>
        <HaulerBadge record={checked.get(id)} />
      </Card>
      <section aria-labelledby="rev-h" className="grid gap-3">
        <h2 id="rev-h" className="text-[20px]">Reviews</h2>
        {reviews.failed ? <p role="alert" className="error-box">The reviews didn&rsquo;t load. Reload the page.</p>
          : reviews.rows.length === 0 ? <EmptyState icon="star" title="No reviews yet" body="Reviews come from members after a haul both sides marked done." /> : <ReviewList reviews={reviews.rows} tz={tz} action={under} />}
      </section>
    </div>
  );
}
