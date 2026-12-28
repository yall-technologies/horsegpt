import Link from "next/link";
import { Icon } from "@core/ui/icons";
import { LinkEditor } from "@features/uploads-documents";
import { linksFor } from "@features/uploads-documents/server";
import { longDate } from "@/lib/care-dates";
import type { VideoLog } from "../data/video-logs";

/** Ride videos a rider and a coach comment on. */
export async function HomeRides({ logs }: { logs: VideoLog[] }) {
  if (!logs.length) return null;
  const vlinks = await linksFor("video", logs.map((l) => l.id));
  return (
    <section aria-labelledby="rides" className="mb-8">
      <h2 id="rides" className="mb-1 text-[19px]">Ride videos for coaching</h2>
      <p className="mb-3 text-[15px] text-muted">Play a ride, add comments at the exact moment, and draw on a paused frame.</p>
      <ul className="grid gap-2">
        {logs.map((l) => (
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
  );
}
