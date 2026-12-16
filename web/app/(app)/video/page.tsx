import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { listReviews, listVideoLogs } from "@/lib/data/vision";
import { longDate, ymdIn } from "@/lib/care-dates";
import { getTz } from "@/lib/tz";
import { KINDS, type ReviewKind } from "@/lib/vision/kinds";

export const metadata: Metadata = { title: "Video and photo AI" };

const START: { href: string; kind: ReviewKind | "identify"; title: string; blurb: string; icon: "video" | "eye" | "camera" | "horse" | "photo" | "image" | "search" }[] = [
  ...(["ride", "gait", "hoof", "saddle", "conformation", "body_condition", "breed"] as const).map((k) => ({
    href: `/video/new/${k}`, kind: k, title: KINDS[k].title, blurb: KINDS[k].blurb, icon: KINDS[k].icon,
  })),
  { href: "/video/identify", kind: "identify", title: "Identify a horse", blurb: "Look up a microchip number, or match a horse's markings to your horses.", icon: "search" },
];

// Hub: start a new look, the ride videos you and your coach comment on, and every past look, newest first.
export default async function VideoHub() {
  const [reviews, logs, tz] = await Promise.all([listReviews({ limit: 60 }), listVideoLogs(12), getTz()]);
  return (
    <>
      <PageHeader title="Video and photo AI" sub="Feedback on rides, a movement check, hoof and saddle scans, body condition and more. Each look is saved here." />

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
              <li key={l.id}>
                <Link href={`/video/${l.id}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <Icon name="video" className="shrink-0 text-teal" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold long-text">{l.horseName ?? "No horse"}: {l.what ?? (l.kind === "run" ? "Run" : "Ride")}</span>
                    <span className="block text-[14px] text-muted">{longDate(l.onDate)}{l.mine ? "" : " · shared with you"}</span>
                  </span>
                  <Icon name="chevronRight" className="shrink-0 text-muted" />
                </Link>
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
              <li key={r.id}>
                <Link href={`/video/review/${r.id}`} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line bg-card px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink">
                  <Badge tone={r.kind === "gait" ? "warn" : "teal"} className="shrink-0">{KINDS[r.kind].short}</Badge>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold long-text">{r.horseName ?? "No horse picked"}</span>
                    <span className="block text-[14px] text-muted">{longDate(ymdIn(r.createdAt, tz))}{r.mine ? "" : " · shared with you"}</span>
                  </span>
                  <Icon name="chevronRight" className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
