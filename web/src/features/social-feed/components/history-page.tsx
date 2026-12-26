import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, toCards } from "@/lib/data/social";
import type { PostRow } from "@/lib/social-card";
import { EmptyState } from "@core/ui/empty-state";
import { ask } from "../data/call";
import { FeedFrame } from "./feed-frame";
import { PostList } from "./post-list";

const BACK = { href: "/feed/settings", label: "Feed settings" };

/** Videos I watched, newest first. Only I can see it. */
export async function HistoryPage() {
  const list = await toCards(await ask<PostRow>("my_watch_history", { p_limit: FEED_PAGE }));
  return (
    <FeedFrame title="Videos I watched" sub="The newest ones. Only you can see this." back={BACK}>
      {list.state !== "ok" ? <LoadFailed what="your history" href="/feed/history" /> : list.rows.length === 0 ? <EmptyState icon="video" title="Nothing watched yet" action={{ label: "Watch videos", href: "/feed/videos" }} /> : <PostList posts={list.rows} now={new Date()} next={null} />}
    </FeedFrame>
  );
}
