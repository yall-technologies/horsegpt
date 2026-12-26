import Link from "next/link";
import { VideoForm, VideoList, moreRows } from "@features/my-horses";
import { loadRuns, loadVideos, videoRules } from "@features/my-horses/server";
import { fmtDay, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";

/** The horse's videos, under its photos. Each can say which result it shows. */
export async function Videos({ animalId, name, canEdit, rows, href }: { animalId: string; name: string; canEdit: boolean; rows?: string; href: string }) {
  const [videos, runs, first, tz] = await Promise.all([loadVideos(animalId), loadRuns(animalId), videoRules(), getTz()]);
  const results = runs.rows.map((r) => ({ id: r.id, label: [r.event, r.day && fmtDay(r.day), r.text].filter(Boolean).join(", ") }));
  const shown = moreRows(rows, first);
  return (
    <section aria-labelledby="videos" className="mt-8 grid max-w-[820px] gap-3">
      <h2 id="videos">Videos</h2>
      {videos.state === "error" ? <p role="alert" className="error-box">Videos didn&rsquo;t load. Reload the page to try again.</p>
        : videos.rows.length ? <VideoList videos={videos.rows.slice(0, shown)} results={results} canEdit={canEdit} /> : <p className="text-muted">No videos of {name} yet.</p>}
      {videos.rows.length > shown && <Link href={`${href}&rows=${shown + first}`} scroll={false} className="inline-flex min-h-12 items-center font-semibold">Show more ({videos.rows.length - shown} older)</Link>}
      {canEdit && <details className="rounded-[14px] border border-line bg-side"><summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Add a video</summary><VideoForm key={videos.rows.length} animalId={animalId} results={results} today={todayIn(tz)} /></details>}
      <p><Link href="/video" className="inline-flex min-h-12 items-center underline">Time a run or get feedback from a video</Link></p>
    </section>
  );
}
