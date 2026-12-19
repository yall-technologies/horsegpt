import Link from "next/link";
import { tagLink } from "./tag-link";
import { LinkCardView } from "./link-card-view";
import { RichBlock } from "./rich-bits";
import type { Rich } from "./rich-data";
import { HandlePeek } from "../people/handle-peek";
import type { FeedPost } from "../feed/social-data";
import { reactAction } from "./social-actions";
import { REASON_LABEL } from "@features/trust-safety";
import { AUDIENCE_LABEL, REACTIONS, initials, ordinal, splitHandles, timeAgo } from "../domain/social-core";
import { Avatar, Icon, buttonClass, cx } from "@core/ui";
import { PostMedia } from "./media";
import { ReportSheet } from "./report-sheet";
import { PostControls } from "../controls/post-controls";
import { splitTags } from "../hashtags/tag-text";
import { AppealForm } from "./appeal-form";
import { ShareOut } from "./share-out";

const LONG = 360;

export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cx("whitespace-pre-line long-text", className)}>
      {splitHandles(text).map((p, i) => (p.handle ? <HandlePeek key={i} handle={p.text} /> : splitTags(p.text).map((t, j) =>
        t.tag ? <Link key={`${i}-${j}`} href={`/tags/${t.tag}`} className="font-semibold">{t.text}</Link> : <span key={`${i}-${j}`}>{t.text}</span>)))}
    </p>
  );
}

function AuthorLink({ name, handle }: { name: string; handle: string | null }) {
  return handle ? <Link href={`/members/${handle}`} className="font-semibold text-ink">{name}</Link> : <span className="font-semibold">{name}</span>;
}

// One post in the feed (full = on its own page: no folding, open report).
export function PostCard({ post, now, full, reportOpen, rich }: { post: FeedPost; now: Date; full?: boolean; reportOpen?: boolean; rich?: Rich }) {
  const long = !full && post.body.length > LONG;
  // An event already shown as the post's event card isn't repeated as a tag.
  const tags = post.tags.filter((t) => !(t.kind === "event" && t.id === post.event?.id)).map(tagLink).filter((t) => t.href);
  const ev = post.event;
  const r = post.result;
  return (
    <article aria-labelledby={`post-${post.id}`} className={cx("grid gap-3 rounded-[16px] border bg-card p-4 md:p-5", post.hidden ? "border-gold-line" : "border-line")}>
      {post.hidden && <HiddenNotice post={post} full={full} />}
      {post.reason && <p className="-mb-1 text-[14px] text-muted">{post.reason}</p>}
      <header className="flex items-start gap-3">
        <Avatar initials={initials(post.author_name)} size={44} />
        <div className="min-w-0 flex-1">
          <h2 id={`post-${post.id}`} className="text-[16.5px] leading-6"><AuthorLink name={post.author_name} handle={post.author_handle} /></h2>
          <p className="flex flex-wrap items-center gap-x-2 text-[14.5px] text-muted">
            <time dateTime={post.created_at}>{timeAgo(post.created_at, now)}</time>
            <span aria-hidden="true">·</span>
            <span>Seen by: {post.audience === "team" && post.team_name ? `${post.team_name} team` : AUDIENCE_LABEL[post.audience] ?? "Members"}</span>
          </p>
        </div>
      </header>

      {post.body && (
        <div>
          <RichText text={long ? post.body.slice(0, LONG).trimEnd() + "…" : post.body} className="text-[16.5px] leading-7" />
          {long && <Link href={`/feed/${post.id}`} className="mt-1 inline-flex min-h-12 items-center font-semibold">Read the whole post</Link>}
        </div>
      )}
      {rich && <RichBlock postId={post.id} rich={rich} />}
      {post.cards?.map((c) => <LinkCardView key={c.url} card={c} />)}

      {r && (
        <div className="flex gap-3 rounded-[14px] border border-line bg-side p-3.5">
          <Icon name="ribbon" size={24} className="mt-0.5 text-gold-ink" />
          <div className="min-w-0">
            <p className="font-semibold">{r.place ? `${ordinal(r.place)} place` : "Result"}{r.time_text ? ` · ${r.time_text}` : ""}</p>
            <p className="long-text">{[r.horse_name, r.class_name].filter(Boolean).join(" · ")}</p>
            <p className="text-[14.5px] text-muted long-text">{r.event_name}{r.event_date ? `, ${new Date(r.event_date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}` : ""}</p>
          </div>
        </div>
      )}

      {ev && (
        <div className="flex gap-3 rounded-[14px] border border-line bg-side p-3.5">
          <Icon name="flag" size={24} className="mt-0.5 text-teal-dark" />
          <div className="min-w-0">
            <p className="font-semibold long-text">{ev.name}</p>
            {ev.starts_on && <p className="text-[14.5px] text-muted">{new Date(ev.starts_on + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</p>}
          </div>
        </div>
      )}

      <PostMedia items={post.media} author={post.author_name} />

      {tags.length > 0 && (
        <ul aria-label="Tagged" className="flex flex-wrap gap-2">
          {tags.map((t) => (
            <li key={t.key}>
              <Link href={t.href} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-line bg-card px-3.5 text-[15px] font-semibold text-ink no-underline hover:bg-soft">
                <Icon name={t.icon} size={18} className="text-muted" /><span className="sr-only">{t.kind}: </span><span className="max-w-[16rem] truncate">{t.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!post.hidden && <footer className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
        {REACTIONS.map((x) => {
          const n = post.reactions[x.value] ?? 0;
          const on = post.my_reaction === x.value;
          return (
            <form key={x.value} action={reactAction}>
              <input type="hidden" name="post" value={post.id} />
              <input type="hidden" name="reaction" value={x.value} />
              {on && <input type="hidden" name="off" value="1" />}
              <button type="submit" aria-pressed={on}
                className={cx("inline-flex min-h-12 items-center gap-1.5 rounded-full border-[1.5px] px-3.5 text-[15px] font-semibold",
                  on ? "border-ink bg-soft text-ink" : "border-line bg-card text-ink hover:bg-soft")}>
                {on && <Icon name="check" size={16} />}{x.label}{n > 0 && <span className="num text-muted">{n}</span>}
              </button>
            </form>
          );
        })}
        {!full && (
          <Link href={`/feed/${post.id}#comments`} className={buttonClass("ghost", "sm", "rounded-full")}>
            <Icon name="chat" size={18} />Comments{post.comment_count > 0 && <span className="num text-muted">{post.comment_count}</span>}
          </Link>
        )}
        {!post.hidden && <ShareOut path={`/feed/${post.id}`} />}
        {!post.mine && (
          <div className={cx(full ? "basis-full" : "ml-auto has-[details[open]]:ml-0 has-[details[open]]:basis-full")}>
            <ReportSheet kind="post" id={post.id} what="this post" open={reportOpen} compact />
            <PostControls postId={post.id} authorId={post.author_id} name={post.author_name} />
          </div>
        )}
      </footer>}
    </article>
  );
}

// SOC-34: the author is told an admin hid the post, which rule it broke, and can delete it or appeal.
function HiddenNotice({ post, full }: { post: FeedPost; full?: boolean }) {
  if (!post.mine) {
    return <p role="status" className="flex gap-2 rounded-[12px] bg-gold-soft px-3.5 py-2.5 text-[15px]"><Icon name="eyeOff" size={18} className="mt-0.5 text-gold-ink" />Hidden from members by an admin.</p>;
  }
  const rule = REASON_LABEL[post.hidden_reason ?? "other"] ?? "Something else";
  return (
    <div role="status" className="grid gap-2 rounded-[14px] border border-gold-line bg-gold-soft p-3.5">
      <p className="flex items-center gap-2 font-semibold"><Icon name="eyeOff" size={20} className="text-gold-ink" />Hidden: only you can see this post</p>
      <p className="text-[15.5px]">An admin hid it after a report. Rule it broke: <strong>{rule}</strong>.</p>
      <p className="text-[15px] text-muted">You can delete it and post again without the problem, or ask us to look again if you think we got it wrong.</p>
      {full ? <AppealForm kind="post" id={post.id} reason={post.hidden_reason ?? "other"} /> : (
        <Link href={`/feed/${post.id}`} className="inline-flex min-h-12 items-center font-semibold">Open it to delete or appeal</Link>
      )}
    </div>
  );
}
