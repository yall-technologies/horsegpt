import Link from "next/link";
import type { FeedPost } from "@/lib/data/social";
import { reactAction } from "@/lib/data/social-actions";
import { AUDIENCE_LABEL, REACTIONS, initials, ordinal, splitHandles, timeAgo } from "@/lib/social-core";
import { Avatar, Icon, buttonClass, cx } from "@/components/ui";
import { PostMedia } from "./media";
import { ReportSheet } from "./report-sheet";

const LONG = 360;

export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cx("whitespace-pre-line long-text", className)}>
      {splitHandles(text).map((p, i) => (p.handle ? <strong key={i} className="font-semibold text-teal-dark">{p.text}</strong> : <span key={i}>{p.text}</span>))}
    </p>
  );
}

function AuthorLink({ name, memberNo }: { name: string; memberNo: number | null }) {
  return memberNo ? <Link href={`/members/${memberNo}`} className="font-semibold text-ink">{name}</Link> : <span className="font-semibold">{name}</span>;
}

// One post in the feed (full = on its own page: no folding, open report).
export function PostCard({ post, now, full, reportOpen }: { post: FeedPost; now: Date; full?: boolean; reportOpen?: boolean }) {
  const long = !full && post.body.length > LONG;
  const tags = [
    post.horse_id && post.horse_name ? { key: "h", href: `/horses/a-${post.horse_id}`, label: post.horse_name, icon: "horse" as const, kind: "Horse" } : null,
    post.profile_slug && post.profile_name ? { key: "p", href: `/profiles/${post.profile_slug}`, label: post.profile_name, icon: "farm" as const, kind: "Page" } : null,
    post.event_id && post.event_name ? { key: "e", href: `/events`, label: post.event_name, icon: "flag" as const, kind: "Event" } : null,
  ].filter((t) => t !== null);
  const r = post.result;
  return (
    <article aria-labelledby={`post-${post.id}`} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      {post.reason && <p className="-mb-1 text-[14px] text-muted">{post.reason}</p>}
      <header className="flex items-start gap-3">
        <Avatar initials={initials(post.author_name)} size={44} />
        <div className="min-w-0 flex-1">
          <h2 id={`post-${post.id}`} className="text-[16.5px] leading-6"><AuthorLink name={post.author_name} memberNo={post.author_member_no} /></h2>
          <p className="flex flex-wrap items-center gap-x-2 text-[14.5px] text-muted">
            <time dateTime={post.created_at}>{timeAgo(post.created_at, now)}</time>
            <span aria-hidden="true">·</span>
            <span>Seen by: {AUDIENCE_LABEL[post.audience] ?? "Members"}</span>
          </p>
        </div>
      </header>

      {post.body && (
        <div>
          <RichText text={long ? post.body.slice(0, LONG).trimEnd() + "…" : post.body} className="text-[16.5px] leading-7" />
          {long && <Link href={`/feed/${post.id}`} className="mt-1 inline-flex min-h-12 items-center font-semibold">Read the whole post</Link>}
        </div>
      )}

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

      <PostMedia items={post.media ?? []} author={post.author_name} />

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

      <footer className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
        {REACTIONS.map((x) => {
          const n = post.reactions?.[x.value] ?? 0;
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
        {!post.mine && (
          <div className={cx(full ? "basis-full" : "ml-auto has-[details[open]]:ml-0 has-[details[open]]:basis-full")}>
            <ReportSheet kind="post" id={post.id} owner={post.author_id} what="this post" open={reportOpen} compact />
          </div>
        )}
      </footer>
    </article>
  );
}
