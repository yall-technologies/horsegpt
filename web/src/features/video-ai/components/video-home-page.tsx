import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { linksFor } from "@features/uploads-documents/server";
import { LinkEditor } from "@features/uploads-documents";
import { listReviews } from "../data/reviews";
import { listVideoLogs } from "../data/video-logs";
import { longDate, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { KINDS, type ReviewKind } from "../domain/kinds";

export const videoHomeMetadata: Metadata = { title: "Video and photo AI" };

const START: { href: string; kind: ReviewKind | "identify"; title: string; blurb: string; icon: "video" | "eye" | "camera" | "horse" | "photo" | "image" | "search" }[] = [
  ...(["ride", "gait", "hoof", "saddle", "conformation", "body_condition", "breed"] as const).map((k) => ({
    href: `/video/new/${k}`, kind: k, title: KINDS[k].title, blurb: KINDS[k].blurb, icon: KINDS[k].icon,
  })),
  { href: "/video/run-clock", kind: "identify", title: "Time a run from video", blurb: "Barrel run time from the video itself: nose across the timer line, frame by frame.", icon: "video" },
  { href: "/video/identify", kind: "identify", title: "Identify a horse", blurb: "Look up a microchip number, or match a horse's markings to your horses.", icon: "search" },
];

// Hub: start a new look, the ride videos you and your coach comment on, and every past look, newest first.
export async function VideoHomePage() {
  const [reviews, logs, tz] = await Promise.all([listReviews({ limit: 60 }), listVideoLogs(12), getTz()]);
  const vlinks = await linksFor("video", [...logs.rows.map((l) => l.id), ...reviews.rows.map((r) => r.id)]);
  return (
    <>
      <PageHeader title="Video and photo AI" sub="Feedback on rides, a movement check, hoof and saddle scans, body condition and more. Each look is saved here." />
      <p role="note" className="mb-6 rounded-[12px] border border-line bg-side px-4 py-3 text-[15px]">
        <span className="font-semibold">What this is. </span>A general-purpose AI model reads frames from your video or photos and writes feedback. It has not been trained on our own horse data, it can be wrong, and it does not replace a vet, farrier, fitter or coach. Use it as a second pair of eyes.
      </p>

      <section aria-labelledby="start" className="mb-8">
        <h2 id="start" className="mb-3 text-[19px]">Start a new look</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {START.map((s) => (
            <li key={s.href}>
              <Link href={s.href} className="flex h-full min-h-11 gap-3 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] bg-teal-soft text-teal"><Icon name={s.icon} size={22} /></span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="font-bold">{s.title}</span>
                  <span className="text-[15px] text-muted">{s.blurb}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {logs.rows.length > 0 && (
        <section aria-labelledby="rides" className="mb-8">
          <h2 id="rides" className="mb-1 text-[19px]">Ride videos for coaching</h2>
          <p className="mb-3 text-[15px] text-muted">Play a ride, add comments at the exact moment, and draw on a paused frame.</p>
          <ul className="grid gap-2">
            {logs.rows.map((l) => (
              <li key={l.id} className="grid gap-1">
                <Link href={`/video/${l.id}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <Icon name="video" className="shrink-0 text-teal" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold long-text">{l.horseName ?? "No horse"}: {l.what ?? (l.kind === "run" ? "Run" : "Ride")}</span>
                    <span className="block text-[14px] text-muted">{longDate(l.onDate)}{l.mine ? "" : " · shared with you"}</span>
                  </span>
                  <Icon name="chevronRight" className="shrink-0 text-muted" />
                </Link>
                {l.mine && <div className="px-2 pb-2"><LinkEditor source="video" sourceId={l.id} initial={vlinks.get(l.id) ?? []} path="/video" /></div>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="past">
        <h2 id="past" className="mb-3 text-[19px]">Past looks</h2>
        {reviews.failed && reviews.rows.length === 0 ? (
          <ErrorState title="Your past looks didn't load." body="It may be a weak signal. Reload the page to try again." />
        ) : reviews.rows.length === 0 ? (
          <EmptyState icon="video" title="No looks yet" body="Pick one above. Your feedback, scans and checks are kept here so you can compare over time." />
        ) : (
          <ul className="grid gap-2">
            {reviews.rows.map((r) => (
              <li key={r.id} className="grid gap-1">
                <Link href={`/video/review/${r.id}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <Badge tone={r.kind === "gait" ? "warn" : "teal"} className="shrink-0">{KINDS[r.kind].short}</Badge>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold long-text">{r.horseName ?? "No horse picked"}</span>
                    <span className="block text-[14px] text-muted">{longDate(ymdIn(r.createdAt, tz))}{r.mine ? "" : " · shared with you"}</span>
                  </span>
                  <Icon name="chevronRight" className="shrink-0 text-muted" />
                </Link>
                {r.mine && <div className="px-2 pb-2"><LinkEditor source="video" sourceId={r.id} initial={vlinks.get(r.id) ?? []} path="/video" /></div>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
