import Link from "next/link";
import { kindLabel, monthName, rideLine, statsLine, type RideCard, type StatsCard } from "@/lib/groups-core";
import { initials, timeAgo } from "@/lib/social-core";
import type { GroupPost } from "@/lib/data/groups";
import { Avatar, Badge, Icon } from "@core/ui";
import { BlockButton, MutedFold } from "@features/trust-safety";
import { MuteButton } from "@/components/social/toggle-forms";
import { ConfirmButton } from "@core/ui/confirm-button";
import { buttonClass } from "@core/ui/button";
import { deletePostAction } from "@/app/(app)/groups/actions";
import { ReportButton } from "./report-button";

// One group in a list (mine or search results). The whole row is one link.
export function GroupRow({ slug, name, kind, members, note, badge }: {
  slug: string; name: string; kind: string; members: number; note?: string | null; badge?: React.ReactNode;
}) {
  return (
    <Link href={`/groups/${slug}`} className="flex min-h-16 items-center gap-3 rounded-[16px] border border-line bg-card p-3 text-ink no-underline hover:bg-soft md:p-4">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[12px] border border-line bg-side text-teal"><Icon name={kind === "ownership" ? "horse" : "profiles"} size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold long-text">{name}</span>
        <span className="block truncate text-[14.5px] text-muted">{[kindLabel(kind), `${members} ${members === 1 ? "member" : "members"}`, note].filter(Boolean).join(" · ")}</span>
      </span>
      {badge}
      <Icon name="chevronRight" size={20} className="shrink-0 text-muted" />
    </Link>
  );
}

// A shared ride or month-stats card inside a group post.
export function ShareCard({ kind, snap }: { kind: "ride" | "ride_stats"; snap: Record<string, unknown> }) {
  if (kind === "ride_stats") {
    const c = snap as StatsCard;
    return (
      <div className="flex gap-3 rounded-[14px] border border-line bg-side p-3.5">
        <Icon name="calendar" size={24} className="mt-0.5 text-teal" />
        <div>
          <p className="font-semibold">Riding in {monthName(c.month)}</p>
          <p className="text-[15px] text-muted">{statsLine(c)}</p>
        </div>
      </div>
    );
  }
  const c = snap as RideCard;
  return (
    <div className="flex gap-3 rounded-[14px] border border-line bg-side p-3.5">
      <Icon name="horse" size={24} className="mt-0.5 text-teal" />
      <div className="min-w-0">
        <p className="font-semibold">{rideLine(c)}</p>
        {(c.on_date || c.what) && <p className="text-[15px] text-muted long-text">{[c.on_date, c.what].filter(Boolean).join(" · ")}</p>}
      </div>
    </div>
  );
}

export function GroupPostCard({ post, slug, now, muted = false }: { post: GroupPost; slug: string; now: Date; muted?: boolean }) {
  return (
    <MutedFold on={muted} name={post.author_name}>
    <article className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <header className="flex items-center gap-3">
        <Avatar initials={initials(post.author_name)} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{post.author_name}</p>
          <p className="text-[14px] text-muted"><time dateTime={post.created_at}>{timeAgo(post.created_at, now)}</time></p>
        </div>
      </header>
      {post.body && <p className="whitespace-pre-line text-[16.5px] leading-7 long-text">{post.body}</p>}
      {post.share_kind && post.share_snapshot && <ShareCard kind={post.share_kind} snap={post.share_snapshot} />}
      <div className="flex flex-wrap items-start gap-2 border-t border-line pt-3">
        {!post.mine && <ReportButton kind="group_post" id={post.id} what="this post" compact />}
        {!post.mine && <MuteButton kind="member" id={post.author} muted={muted} back={`/groups/${slug}`} />}
        {!post.mine && <BlockButton userId={post.author} back={`/groups/${slug}`} label="Block" />}
        {post.can_delete && (
          <form action={deletePostAction}>
            <input type="hidden" name="post" value={post.id} /><input type="hidden" name="slug" value={slug} />
            <ConfirmButton label="Delete" confirmLabel="Tap again to delete this post" className={buttonClass("ghost", "sm")} />
          </form>
        )}
      </div>
    </article>
    </MutedFold>
  );
}

export function YoungBadge() {
  return <Badge tone="teal">Under 18</Badge>;
}
