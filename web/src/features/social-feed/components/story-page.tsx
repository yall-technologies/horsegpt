import Image from "next/image";
import Link from "next/link";
import { ReportSheet } from "@/components/social/report-sheet";
import { reactAction } from "@/lib/data/social-actions";
import type { FeedPost } from "@/lib/social-card";
import { REACTIONS, isUuid, timeAgo } from "@/lib/social-core";
import { buttonClass, ButtonLink } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { EmptyState } from "@core/ui/empty-state";
import { Icon } from "@core/ui/icons";
import { storiesOf, storyHighlights, storyTray } from "../data/stories";
import { feedSwitches } from "../data/switches";
import { FeedFrame } from "./feed-frame";
import { MyStoryTools } from "./my-story-tools";
import { RichText } from "./rich-text";
import { ClipPlayer } from "@/components/social/clip-player";
import { PostLabels } from "./post-labels";
import { StoryClock } from "./story-clock";
import { StorySticker } from "./story-sticker";

function Picture({ story }: { story: FeedPost }) {
  const m = story.media[0];
  if (!m) return <div className="grid min-h-72 place-items-center bg-side p-6 text-center"><RichText text={story.body} className="text-[22px] font-semibold leading-8" /></div>;
  if (!m.url) return <p className="grid min-h-72 place-items-center bg-side p-6 text-muted">This {m.kind} can&rsquo;t be shown right now.</p>;
  if (m.kind === "video" && (story.more.clip || story.more.sound_url)) return <ClipPlayer url={m.url} clip={story.more.clip} sound={story.more.sound_url} label={story.alts[0] || `Video from ${story.author_name}`} className="max-h-[70vh]" />;
  return m.kind === "video"
    ? <video src={m.url} controls autoPlay playsInline muted className="max-h-[70vh] w-full bg-ink object-contain" aria-label={story.alts[0] || `Video from ${story.author_name}`} />
    : <div className="relative h-[min(70vh,640px)] w-full bg-ink"><Image src={m.url} alt={story.alts[0] || `Photo from ${story.author_name}`} fill unoptimized sizes="680px" className="object-contain" /></div>;
}

function Answer({ story }: { story: FeedPost }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {REACTIONS.map((r) => {
        const on = story.my_reaction === r.value;
        return (
          <form key={r.value} action={reactAction}>
            <input type="hidden" name="post" value={story.id} /><input type="hidden" name="reaction" value={r.value} />{on && <input type="hidden" name="off" value="1" />}
            <button type="submit" aria-pressed={on} className={buttonClass(on ? "primary" : "secondary", "sm", "rounded-full")}>{r.label}</button>
          </form>
        );
      })}
      {!story.page && <ButtonLink href={`/messages/new?to=${story.author_id}`} size="sm" icon="envelope" className="rounded-full">Reply in a message</ButtonLink>}
      <ReportSheet kind="post" id={story.id} what="this story" compact />
    </div>
  );
}

/** One person's or page's stories, one on a screen. ?n= is which one, ?in= a highlight kept past its day. */
export async function StoryPage({ params, searchParams }: { params: Promise<{ owner: string }>; searchParams: Promise<{ n?: string; in?: string }> }) {
  const [{ owner }, q] = await Promise.all([params, searchParams]);
  const none = <FeedFrame><EmptyState icon="camera" title="No story here now" body="A story shows for a short time, then it's gone for everyone but the person who made it." action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  if (!isUuid(owner) || !(await feedSwitches()).stories) return none;
  const [list, highlights, tray] = await Promise.all([storiesOf(owner, q.in ?? null), storyHighlights(owner), storyTray()]);
  const at = Math.min(Math.max(0, Number(q.n) || 0), list.rows.length - 1);
  const story = list.rows[at];
  if (!story) return none;
  const here = (n: number) => `/feed/stories/${owner}?n=${n}${q.in ? `&in=${encodeURIComponent(q.in)}` : ""}`;
  const after = tray.rows.find((t) => t.unseen > 0 && !t.mine && t.owner !== owner);
  const next = at + 1 < list.rows.length ? here(at + 1) : after && !q.in ? `/feed/stories/${after.owner}` : "/feed";
  const back = at > 0 ? here(at - 1) : null;
  return (
    <FeedFrame>
      <article aria-label={`Story ${at + 1} of ${list.rows.length} from ${story.author_name}`} className="grid gap-3 overflow-hidden rounded-[16px] border border-line bg-card">
        <div aria-hidden="true" className="flex gap-1 px-3 pt-3">{list.rows.map((s, i) => <span key={s.id} className={cx("h-1 flex-1 rounded-full", i <= at ? "bg-teal" : "bg-soft")} />)}</div>
        <p className="px-4"><strong>{story.author_name}</strong> <span className="text-[14.5px] text-muted">{timeAgo(story.created_at)}{q.in ? ` · ${q.in}` : ""}</span></p>
        <Picture story={story} />
        {story.more.sound_url && story.media[0]?.kind !== "video" && <audio src={story.more.sound_url} controls className="w-full px-4" aria-label={`Sound from ${story.author_name}`} />}
        {story.more.sticker && <StorySticker sticker={story.more.sticker} answerTo={story.mine || story.page ? null : story.author_id} />}
        <div className="px-4 empty:hidden"><PostLabels post={story} /></div>
        {story.body && story.media.length > 0 && <RichText text={story.body} className="px-4 text-[17px]" />}
        <div className="flex items-center justify-between gap-2 px-2">
          {back ? <Link href={back} className="inline-flex min-h-12 items-center gap-1 px-3 font-semibold"><Icon name="chevronLeft" size={18} />Before</Link> : <span />}
          <StoryClock key={story.id} post={story.id} mine={story.mine} next={next} back={back} still={story.media[0]?.kind !== "video"} />
          <Link href={next} className="inline-flex min-h-12 items-center gap-1 px-3 font-semibold">{next === "/feed" ? "Done" : "Next"}<Icon name="chevronRight" size={18} /></Link>
        </div>
        <div className="border-t border-line p-4">{story.mine ? <MyStoryTools story={story} /> : <Answer story={story} />}</div>
      </article>
      {highlights.rows.length > 0 && (
        <nav aria-label="Highlights" className="flex flex-wrap gap-2">{highlights.rows.map((h) => <ButtonLink key={h.name} href={`/feed/stories/${owner}?in=${encodeURIComponent(h.name)}`} size="sm" icon="star">{h.name}</ButtonLink>)}</nav>
      )}
    </FeedFrame>
  );
}
