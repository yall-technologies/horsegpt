import Link from "next/link";
import type { Metadata } from "next";
import { coachingList, ownVideos, type CoachingRow } from "../data/coaching";
import { getTz } from "@core/config/tz";
import { todayIn } from "@/lib/care-dates";
import { Badge, EmptyState, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { ShareRideForm } from "../components/coaching/share-form";
import { ISO_DATE_CHARS } from "@core/config/units";

export const coachingMetadata: Metadata = { title: "Coaching" };
const day = (s: string) => new Date(`${s.slice(0, ISO_DATE_CHARS)}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function Row({ r }: { r: CoachingRow }) {
  return (
    <Link href={`/coaching/${r.log_id}`} className="flex min-h-[72px] items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name="video" /></span>
      <span className="grid min-w-0 flex-1">
        <span className="truncate font-semibold">{r.what || "Ride"}{r.horse_name ? ` · ${r.horse_name}` : ""}</span>
        <span className="truncate text-[14.5px] text-muted">
          {day(r.on_date)} · {r.role === "coach" ? `from ${r.other_names ?? "a rider"}` : r.other_names ? `shared with ${r.other_names}` : "not shared now"}
        </span>
      </span>
      {r.comments > 0 ? <Badge tone="teal">{r.comments} {r.comments === 1 ? "comment" : "comments"}</Badge> : <Badge>No comments yet</Badge>}
      <Icon name="chevronRight" size={18} className="text-muted" />
    </Link>
  );
}

export async function CoachingPage() {
  const [list, own, tz] = await Promise.all([coachingList(), ownVideos(), getTz()]);
  const coach = list.rows.filter((r) => r.role === "coach");
  const mine = list.rows.filter((r) => r.role === "rider");
  const listed = new Set(list.rows.map((r) => r.log_id));
  const unshared = own.rows.filter((v) => !listed.has(v.id));
  const today = todayIn(tz);
  return (
    <div className="mx-auto grid max-w-[760px] grid-cols-[minmax(0,1fr)] gap-6">
      <Link href="/ride" className="-mb-4 inline-flex min-h-12 items-center gap-1 justify-self-start font-semibold"><Icon name="chevronLeft" size={18} />Riding</Link>
      <PageHeader title="Coaching" sub="Share a ride video with your coach. They comment at the exact moment, and you see it on the video." />
      {list.state === "missing" ? (
        <EmptyState icon="video" title="Coaching isn't switched on yet" body="Soon you can share ride videos with your coach and get comments right on the video." />
      ) : list.state === "error" ? (
        <LoadFailed what="your coaching videos" href="/coaching" />
      ) : (
        <>
          {coach.length > 0 && (
            <section aria-labelledby="c-h" className="grid gap-3">
              <h2 id="c-h">Shared with you to coach</h2>
              <ul className="grid gap-2">{coach.map((r) => <li key={r.log_id}><Row r={r} /></li>)}</ul>
            </section>
          )}
          <section aria-labelledby="m-h" className="grid gap-3">
            <h2 id="m-h">Your shared rides</h2>
            {mine.length === 0 ? (
              <p className="rounded-[14px] border border-line bg-side px-4 py-3">You haven&rsquo;t shared a ride yet. Use the form below: it takes about a minute.</p>
            ) : (
              <ul className="grid gap-2">{mine.map((r) => <li key={r.log_id}><Row r={r} /></li>)}</ul>
            )}
          </section>
          {unshared.length > 0 && (
            <section aria-labelledby="u-h" className="grid gap-3">
              <h2 id="u-h">Your videos not shared with anyone</h2>
              <ul className="grid gap-2">
                {unshared.map((v) => (
                  <li key={v.id}>
                    <Link href={`/coaching/${v.id}`} className="flex min-h-14 flex-wrap items-center gap-2 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                      <Icon name="video" className="text-teal" /><span className="min-w-0 flex-1 font-semibold long-text">{v.what || "Ride"}</span><span className="text-[14.5px] text-muted">{day(v.on_date)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {own.state === "error" && <LoadFailed what="your other videos" href="/coaching" />}
          <ShareRideForm today={today} />
        </>
      )}
    </div>
  );
}
