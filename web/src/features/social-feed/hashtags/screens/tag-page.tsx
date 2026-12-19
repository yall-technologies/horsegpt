import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { listFeed } from "../../feed/social-data";
import { PostFeed } from "../../posts/post-feed";
import { LoadFailed } from "../../posts/states";
import { tagByName } from "../hashtag-data";
import { cleanTag, isTag } from "../tag-text";
import { FollowTag } from "../follow-tag";

export async function generateTagMetadata({ params }: { params: Promise<{ tag: string }> }): Promise<Metadata> {
  return { title: `#${cleanTag(decodeURIComponent((await params).tag))}` };
}

// W34: every post with one #tag that the viewer may see, newest first.
export async function TagScreen({ params, searchParams }: { params: Promise<{ tag: string }>; searchParams: Promise<{ before?: string }> }) {
  const tag = cleanTag(decodeURIComponent((await params).tag));
  const sp = await searchParams;
  const back = <Link href="/hubs" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Hubs and tags</Link>;
  const on = await socialSwitch("social_hashtags");
  const t = on && isTag(tag) ? await tagByName(tag) : null;
  if (!t) return <div className="mx-auto grid max-w-[680px] gap-3">{back}<EmptyState icon="search" title={`No posts with #${tag} yet`} body="Use it in a post and it starts here." action={{ label: "Write a post", href: "/feed/new" }} /></div>;
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const [feed, L] = await Promise.all([listFeed("hashtag", before, t.id), socialLimits()]);
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      {back}
      <div className="flex flex-wrap items-center justify-between gap-2"><h1>#{tag}</h1><FollowTag id={t.id} kind="tag" following={t.following} label={`#${tag}`} /></div>
      {feed.state === "error" ? <LoadFailed what="these posts" href={`/tags/${tag}`} />
        : feed.rows.length === 0 ? <p className="text-muted">No posts you can see yet.</p>
        : <PostFeed posts={feed.rows} base={`/tags/${tag}`} pageSize={L.social_feed_page_size} />}
    </div>
  );
}
