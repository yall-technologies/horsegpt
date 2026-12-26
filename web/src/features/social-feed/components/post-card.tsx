import Link from "next/link";
import { PostMedia } from "@/components/social/media";
import type { FeedPost } from "@/lib/social-card";
import { AUDIENCE_LABEL, initials, timeAgo } from "@/lib/social-core";
import { Avatar } from "@core/ui/avatar";
import { Badge } from "@core/ui/badge";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { HiddenNotice } from "./hidden-notice";
import { LocalTime } from "./local-time";
import { PollView } from "./poll-view";
import { PostBar } from "./post-bar";
import { PostExtra, pairShown } from "./post-extra";
import { PostLabels } from "./post-labels";
import { PostMenu } from "./post-menu";
import { PostTags } from "./post-tags";
import { QuoteCard } from "./quote-card";
import { RichText } from "./rich-text";
import { SharedEvent, SharedResult } from "./shared-card";
import { ToneCard } from "./tone-card";

const LONG = 360;
const seenBy = (p: FeedPost) => (p.group ? p.group.name : p.audience === "team" && p.team_name ? `${p.team_name} team` : AUDIENCE_LABEL[p.audience] ?? "Members");

function Name({ post }: { post: FeedPost }) {
  const href = post.page?.slug ? `/profiles/${post.page.slug}` : post.author_handle && !post.page ? `/members/${post.author_handle}` : null;
  return href ? <Link href={href} className="font-semibold text-ink">{post.author_name}</Link> : <span className="font-semibold">{post.author_name}</span>;
}

function Facts({ post, now }: { post: FeedPost; now: Date }) {
  const dot = <span aria-hidden="true">·</span>;
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-[14.5px] text-muted">
      {post.state === "scheduled" && post.publish_at ? <span>Goes up <LocalTime at={post.publish_at} /></span> : <time dateTime={post.created_at}>{timeAgo(post.created_at, now)}</time>}
      {dot}<span>Seen by: {post.group ? <Link href={`/groups/${post.group.slug}`} className="text-muted underline">{seenBy(post)}</Link> : seenBy(post)}</span>
      {post.place && <>{dot}<span className="inline-flex items-center gap-1"><Icon name="pin" size={15} />{post.place}</span></>}
      {post.edited_at && <>{dot}<Link href={`/feed/${post.id}/history`} className="text-muted underline">Edited</Link></>}
      {post.mine && post.views !== null && post.views > 0 && <>{dot}<span className="num">{post.views} {post.views === 1 ? "person" : "people"} saw it</span></>}
    </p>
  );
}

/** One post in a list (full = on its own page: no folding, open report). */
export function PostCard({ post, now, full, reportOpen }: { post: FeedPost; now: Date; full?: boolean; reportOpen?: boolean }) {
  const long = !full && post.body.length > LONG, { more } = post;
  const tone = more.tone && post.body.length <= LONG && !post.media.length && !more.file && !more.live ? more.tone : null;
  return (
    <article aria-labelledby={`post-${post.id}`} data-post={post.id} className={cx("grid grid-cols-[minmax(0,1fr)] gap-3 rounded-[16px] border bg-card p-4 md:p-5", post.hidden ? "border-gold-line" : "border-line")}>
      {post.hidden && <HiddenNotice post={post} full={full} />}
      {post.state === "waiting" && <Badge tone="warn" className="justify-self-start">Waiting for a group admin</Badge>}
      {post.pinned && <Badge className="justify-self-start"><Icon name="pin" size={14} />Pinned</Badge>}
      {post.reason && <p className="-mb-1 text-[14px] text-muted">{post.reason}</p>}
      <header className="flex items-start gap-3">
        <Avatar initials={initials(post.author_name)} size={44} />
        <div className="min-w-0 flex-1">
          <h2 id={`post-${post.id}`} className="text-[16.5px] leading-6 long-text"><Name post={post} /></h2>
          <Facts post={post} now={now} />
        </div>
        <PostMenu post={post} full={full} />
      </header>
      <PostLabels post={post} />
      {tone ? <ToneCard text={post.body} tone={tone} /> : post.body && (
        <div>
          <RichText text={long ? `${post.body.slice(0, LONG).trimEnd()}…` : post.body} className="text-[16.5px] leading-7" />
          {long && <Link href={`/feed/${post.id}`} className="mt-1 inline-flex min-h-12 items-center font-semibold">Read the whole post</Link>}
        </div>
      )}
      {post.poll && <PollView post={post.id} poll={post.poll} />}
      {post.result && <SharedResult r={post.result} />}
      {post.event && <SharedEvent e={post.event} />}
      {!pairShown(post) && <PostMedia items={post.media} alts={post.alts} captions={more.captions} clip={more.clip} sound={more.sound_url} likes={post.mine || post.my_reaction ? undefined : post.id} author={post.author_name} all={full} href={`/feed/${post.id}`} />}
      <PostExtra post={post} full={full} />
      {post.quote && <QuoteCard quote={post.quote} />}
      <PostTags tags={post.tags} />
      {!post.hidden && post.state === "live" && <PostBar post={post} full={full} reportOpen={reportOpen} />}
    </article>
  );
}
