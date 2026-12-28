import Link from "next/link";
import { ActionForm } from "@/components/community/action-form";
import { PostMedia } from "@/components/social/media";
import { AUDIENCE_LABEL } from "@/lib/social-core";
import { ButtonLink } from "@core/ui/button";
import { ErrorState } from "@core/ui/error-state";
import { dropRunVideo } from "../actions/drop-run-video";
import { runVideos } from "../data/run-videos";

/** Videos members put on one run, and the way to add one. Each is a post, so its comments and Report are there. */
export async function RunVideos({ token, runKey, most }: { token: string; runKey: string; most: number }) {
  const videos = await runVideos(runKey, most);
  return (
    <section aria-labelledby="video-h" className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <h2 id="video-h" className="text-[19px]">Video of this run</h2>
      {!videos ? <ErrorState title="The videos didn't load" body="Try again in a minute." /> : videos.length === 0 ? <p className="text-[15.5px] text-muted">No video of this run yet.</p> : (
        <ul className="grid gap-4" data-testid="run-videos">
          {videos.map((v) => (
            <li key={v.id} className="grid gap-2">
              <PostMedia items={v.media} author={v.author_name} clip={v.more.clip} sound={v.more.sound_url} />
              <p className="text-[15px]"><span className="text-muted">From</span> <strong>{v.author_name}</strong>{v.mine && <> · <span className="text-muted">Seen by:</span> <span>{AUDIENCE_LABEL[v.audience] ?? v.audience}</span></>}</p>
              <p><Link href={`/feed/${v.id}`} className="inline-flex min-h-12 items-center font-semibold underline">{v.mine ? "Open my post" : "Comment or report"}</Link></p>
              {v.mine && <ActionForm action={dropRunVideo} hidden={{ run: token, post: v.id }} submit="Take it off this run" variant="secondary" />}
            </li>
          ))}
        </ul>
      )}
      <div><ButtonLink href={`/feed/new?run=${token}`} icon="video">Add a video</ButtonLink></div>
    </section>
  );
}
