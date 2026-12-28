import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { LinkEditor } from "@features/uploads-documents";
import { linksFor } from "@features/uploads-documents/server";
import type { Loaded } from "@core/data/db";
import { longDate, ymdIn } from "@/lib/care-dates";
import type { Review } from "../data/reviews";
import { KINDS } from "../domain/kinds";

/** Every past look, newest first. */
export async function HomeLooks({ reviews, tz }: { reviews: Loaded<Review>; tz: string }) {
  const vlinks = await linksFor("video", reviews.rows.map((r) => r.id));
  return (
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
  );
}
