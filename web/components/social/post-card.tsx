import Link from "next/link";
import type { FeedPost } from "@/lib/data/social";
import { reactAction } from "@/lib/data/social-actions";
import { REASON_LABEL } from "@features/trust-safety";
import { AUDIENCE_LABEL, REACTIONS, type Reaction, initials, ordinal, splitHandles, timeAgo } from "@/lib/social-core";
import { Avatar, Icon, cx, type IconName } from "@core/ui";
import { PostMedia } from "./media";
import { ReportSheet } from "./report-sheet";
import { AppealForm } from "./appeal-form";
import { ShareOut } from "./share-out";

const LONG = 360;
const REACTION_ICON: Record<Reaction, IconName> = { like: "heart", love: "star", congrats: "trophy" };

export function RichText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cx("whitespace-pre-line long-text", className)}>
      {splitHandles(text).map((p, i) => (p.handle ? <strong key={i} className="font-semibold text-teal-dark">{p.text}</strong> : <span key={i}>{p.text}</span>))}
    </p>
  );
}

function AuthorLink({ name, handle }: { name: string; handle: string | null }) {
  return handle ? <Link href={`/members/${handle}`} className="font-bold text-ink no-underline hover:underline">{name}</Link> : <span className="font-semibold">{name}</span>;
}

// One post in the feed (full = on its own page: no folding, open report).
export function PostCard({ post, now, full, reportOpen }: { post: FeedPost; now: Date; full?: boolean; reportOpen?: boolean }) {
  const long = !full && post.body.length > LONG;
  const tags = post.tags.map((t) => ({
    key: `${t.kind}-${t.id}`,
    href: t.kind === "animal" ? `/horses/a-${t.id}` : t.kind === "profile" ? (t.slug ? `/profiles/${t.slug}` : "") : (t.handle ? `/members/${t.handle}` : ""),
    label: t.name, icon: t.kind === "animal" ? ("horse" as const) : t.kind === "profile" ? ("farm" as const) : ("user" as const),
    kind: t.kind === "animal" ? "Horse" : t.kind === "profile" ? "Page" : "Member",
  })).filter((t) => t.href);
  const ev = post.event;
  const r = post.result;
  return (
    <article aria-labelledby={`post-${post.id}`} className={cx("grid gap-3 bg-card px-4 pb-2 pt-4", full && "md:rounded-[16px]")}>
      {post.hidden && <HiddenNotice post={post} full={full} />}
      {post.reason && <p className="-mb-1 text-[14px] text-muted">{post.reason}</p>}
      <header className="flex items-start gap-3">
        <Avatar initials={initials(post.author_name)} size={40} />
        <div className="min-w-0 flex-1">
          <h2 id={`post-${post.id}`} className="text-[15px] font-normal leading-5">
            <AuthorLink name={post.author_name} handle={post.author_handle} />
            {post.author_handle && <span className="text-muted"> @{post.author_handle}</span>}
          </h2>
          <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted">
            <time dateTime={post.created_at}>{timeAgo(post.created_at, now)}</time>
            <span aria-hidden="true">·</span>
            <span><span className="sr-only">Seen by: </span> {post.audience === "team" && post.team_name ? `${post.team_name} team` : AUDIENCE_LABEL[post.audience] ?? "Members"}</span>
          </p>
        </div>
      </header>

      {post.body && (
        <div>
          <RichText text={long ? post.body.slice(0, LONG).trimEnd() + "…" : post.body} className="text-[16px] leading-[1.45]" />
          {long && <Link href={`/feed/${post.id}`} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-teal-ink no-underline">Read more<span className="sr-only"> of this post</span></Link>}
        </div>
      )}

      {r && (
        <div className="flex gap-3 rounded-[14px] bg-side p-3.5">
          <Icon name="ribbon" size={24} className="mt-0.5 text-gold-ink" />
          <div className="min-w-0">
            <p className="font-semibold">{r.place ? `${ordinal(r.place)} place` : "Result"}{r.time_text ? ` · ${r.time_text}` : ""}</p>
            <p className="long-text">{[r.horse_name, r.class_name].filter(Boolean).join(" · ")}</p>
            <p className="text-[14.5px] text-muted long-text">{r.event_name}{r.event_date ? `, ${new Date(r.event_date + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}` : ""}</p>
          </div>
        </div>
      )}

      {ev && (
        <div className="flex gap-3 rounded-[14px] bg-side p-3.5">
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
              <Link href={t.href} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-soft px-3.5 text-[14px] font-semibold text-ink no-underline hover:bg-soft">
                <Icon name={t.icon} size={18} className="text-muted" /><span className="sr-only">{t.kind}: </span><span className="max-w-[16rem] truncate">{t.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {!post.hidden && <footer className="-mx-2.5 flex flex-wrap items-center gap-1 text-muted">
        {REACTIONS.map((x) => {
          const n = post.reactions[x.value] ?? 0;
          const on = post.my_reaction === x.value;
          return (
            <form key={x.value} action={reactAction}>
              <input type="hidden" name="post" value={post.id} />
              <input type="hidden" name="reaction" value={x.value} />
              {on && <input type="hidden" name="off" value="1" />}
              <button type="submit" aria-pressed={on}
                className={cx("inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-[14px] font-semibold hover:bg-soft", on && "text-teal-ink")}>
                <Icon name={REACTION_ICON[x.value]} size={20} fill={on ? "currentColor" : "none"} />
                <span className={full ? undefined : "sr-only"}>{x.label}</span>{n > 0 && <span className="num">{n}</span>}
              </button>
            </form>
          );
        })}
        {!full && (
          <Link href={`/feed/${post.id}#comments`} className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-[14px] font-semibold text-muted no-underline hover:bg-soft hover:text-ink">
            <Icon name="chat" size={20} /><span className="sr-only">Comments</span>{post.comment_count > 0 && <span className="num">{post.comment_count}</span>}
          </Link>
        )}
        {!post.hidden && <ShareOut path={`/feed/${post.id}`} />}
        {!post.mine && (
          <div className={cx(full ? "basis-full" : "ml-auto has-[details[open]]:ml-0 has-[details[open]]:basis-full")}>
            <ReportSheet kind="post" id={post.id} what="this post" open={reportOpen} compact />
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
