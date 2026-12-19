import Link from "next/link";
import { initials, timeAgo } from "@features/social-feed";
import { Avatar, Badge, Icon, cx } from "@core/ui";
import type { InboxRow } from "../services/list-inbox";
import { KIND_LABEL } from "../domain/thread-kind";
import type { Streak } from "../services/come-back-reads";
import { streakLabel } from "../domain/come-back";

// One conversation in the inbox: name, last message, time, unread count, streak, and markers for pinned, muted and
// group kinds.
// compact (laptop side list): name, time and unread only, so the open chat's words show once on the page.
export function ThreadRow({ t, now, streak, compact }: { t: InboxRow; now: Date; streak?: Streak; compact?: boolean }) {
  const bold = t.unread > 0 && !t.muted;
  return (
    <Link href={`/messages/${t.thread_id}`} className="flex min-h-[72px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">
      <Avatar initials={initials(t.title)} size={44} />
      <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-0.5">
        <span className="flex items-baseline gap-2">
          <span className={cx("min-w-0 flex-1 truncate", bold ? "font-bold" : "font-semibold")}>{t.title}</span>
          {t.pinned && <span className="shrink-0 text-[13.5px] text-muted">Pinned</span>}
          {t.last_at && <time dateTime={t.last_at} className="shrink-0 text-[14px] text-muted">{timeAgo(t.last_at, now)}</time>}
        </span>
        {compact ? (t.unread > 0 && <Badge tone={t.muted ? "neutral" : "teal"}><span className="num">{t.unread}</span> new</Badge>) : <span className="flex items-center gap-2">
          <span className={cx("min-w-0 flex-1 truncate text-[15px]", bold ? "text-ink" : "text-muted")}>
            {t.kind !== "direct" && <span className="font-semibold">{KIND_LABEL[t.kind]} · </span>}
            {t.last_body === "[attachment]" ? "Photo or file" : t.last_body ?? "No messages yet"}
          </span>
          {streak?.alive && streak.count >= 2 && <span className="shrink-0 text-[13.5px] font-semibold text-teal">{streakLabel(streak.count)}</span>}
          {t.muted && <span className="shrink-0 text-[13.5px] text-muted">Muted</span>}
          {t.unread > 0 && <Badge tone={t.muted ? "neutral" : "teal"}><span className="num">{t.unread}</span> new</Badge>}
        </span>}
      </span>
      <Icon name="chevronRight" size={18} className="text-muted max-md:hidden" />
    </Link>
  );
}
