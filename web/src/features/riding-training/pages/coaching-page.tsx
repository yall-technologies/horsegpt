import Link from "next/link";
import type { Metadata } from "next";
import { coachingList, type CoachingRow } from "../data/coaching";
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
  const list = await coachingList();
  const coach = list.rows.filter((r) => r.role === "coach");
  const mine = list.rows.filter((r) => r.role === "rider");
  const today = new Date().toISOString().slice(0, ISO_DATE_CHARS);
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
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
          <ShareRideForm today={today} />
        </>
      )}
    </div>
  );
}
