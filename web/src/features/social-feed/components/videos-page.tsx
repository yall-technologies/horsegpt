import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import { EmptyState } from "@core/ui/empty-state";
import { mySocialPrefs } from "../data/people";
import { feedSwitches } from "../data/switches";
import { nextPage, pageOf } from "../domain/paging";
import { FeedFrame } from "./feed-frame";
import { VideoStack } from "./video-stack";

/** Videos one under the other, newest first. */
export async function VideosPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const page = pageOf(await searchParams);
  const [on, prefs] = await Promise.all([feedSwitches(), mySocialPrefs()]);
  if (!on.videos) return <FeedFrame title="Videos"><EmptyState icon="video" title="Videos are switched off right now" action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  const list = await listPosts({ tab: "videos", ...page });
  const clips = list.rows.flatMap((p) => p.media.map((m, i) => ({ m, alt: p.alts[i] })).filter((x) => x.m.kind === "video" && x.m.url).slice(0, 1)
    .map(({ m, alt }) => ({ post: p.id, url: m.url ?? "", alt: alt || `Video from ${p.author_name}`, by: p.author_name, body: p.body, comments: p.comment_count })));
  return (
    <FeedFrame title="Videos" sub="Runs, rides and barn life from people and pages you can see.">
      {list.state !== "ok" ? <LoadFailed what="the videos" href="/feed/videos" /> : clips.length === 0
        ? <EmptyState icon="video" title={page.before ? "No older videos" : "No videos yet"} body="Add a video to a post and it shows here." action={{ label: "Post a video", href: "/feed/new" }} />
        : <VideoStack clips={clips} playNext={prefs.play_next} next={nextPage("/feed/videos", page, list.rows.length, FEED_PAGE, false, list.rows.at(-1)?.created_at)} />}
    </FeedFrame>
  );
}
