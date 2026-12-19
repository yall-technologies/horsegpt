import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, Icon } from "@core/ui";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { listFeed } from "../../feed/social-data";
import { PostFeed } from "../../posts/post-feed";
import { LoadFailed } from "../../posts/states";
import { hubBySlug } from "../hashtag-data";
import { FollowTag } from "../follow-tag";

export const hubMetadata: Metadata = { title: "Hub" };

// W34: one discipline hub: posts with any of its tags, its tags, follow.
export async function HubScreen({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ before?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const back = <Link href="/hubs" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Hubs</Link>;
  const h = (await socialSwitch("social_hubs")) ? await hubBySlug(slug) : null;
  if (!h) return <div className="mx-auto grid max-w-[680px] gap-3">{back}<EmptyState icon="search" title="This hub isn't here" body="It may have been renamed or switched off." action={{ label: "All hubs", href: "/hubs" }} /></div>;
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const [feed, L] = await Promise.all([listFeed("hub", before, h.id), socialLimits()]);
  return (
    <div className="mx-auto grid max-w-[680px] gap-3">
      {back}
      <div className="flex flex-wrap items-center justify-between gap-2"><h1>{h.name}</h1><FollowTag id={h.id} kind="hub" following={h.following} label={h.name} /></div>
      {h.about && <p className="text-muted">{h.about}</p>}
      <ul className="flex flex-wrap gap-2">{h.tags.map((t) => <li key={t}><Link href={`/tags/${t}`} className="inline-flex min-h-12 items-center rounded-full border border-line px-4 font-semibold">#{t}</Link></li>)}</ul>
      {feed.state === "error" ? <LoadFailed what="this hub" href={`/hubs/${h.slug}`} />
        : feed.rows.length === 0 ? <p className="text-muted">No posts yet. Use one of these tags in a post and it shows here.</p>
        : <PostFeed posts={feed.rows} base={`/hubs/${h.slug}`} pageSize={L.social_feed_page_size} />}
    </div>
  );
}
