import Link from "next/link";
import { Badge, Icon, cx } from "@core/ui";
import { timeAgo } from "@/lib/social-core";
import { AVATAR, BADGE_MAX, ICON } from "../../config/ui";
import type { ChatRow } from "../../domain/types";
import { scrubDm } from "../../domain/scrub-dm";
import { Face } from "../parts/face";

const KIND = { direct: null, group: "Group", barn: "Barn", page: "Page" } as const;

/** One chat in a list. slim leaves out the last message, for the list beside an open chat. */
export function ChatLine({ r, now, on, slim }: { r: ChatRow; now: Date; on?: boolean; slim?: boolean }) {
  const isNew = r.unread > 0 && !on;
  const by = r.last_mine ? "You: " : r.last_by ? `${r.last_by}: ` : "";
  const tag = r.my_page && r.page_name ? `To ${r.page_name}` : KIND[r.kind];
  const words = r.kind === "direct" && r.preview ? scrubDm(r.preview).text : r.preview;
  return (
    <Link href={`/messages/${r.chat}`} aria-current={on ? "page" : undefined} className={cx("flex min-h-16 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft", on && "bg-soft")}>
      <Face title={r.title} kind={r.kind} photo={r.photo} size={slim ? AVATAR.head : AVATAR.row} />
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="flex items-center gap-2">
          <span data-no-translate className={cx("min-w-0 truncate", isNew ? "font-bold" : "font-semibold")}>{r.title}</span>
          {r.pinned ? <Icon name="pin" size={ICON.small} aria-label="Pinned" aria-hidden={false} role="img" className="shrink-0 text-muted" /> : null}
          {r.muted ? <span className="shrink-0 text-[13px] text-muted">Muted</span> : null}
        </span>
        {slim ? null : <span data-no-translate={words ? "" : undefined} className={cx("truncate text-[15px]", isNew ? "text-ink" : "text-muted")}>{words ? `${by}${words}` : "No messages yet"}</span>}
        {tag && !slim ? <span className="truncate text-[13.5px] text-muted">{tag}</span> : null}
      </span>
      <span className="grid shrink-0 justify-items-end gap-1">
        {r.last_at && !slim ? <time dateTime={r.last_at} className="text-[13.5px] text-muted">{timeAgo(r.last_at, now)}</time> : null}
        {isNew ? <Badge tone="teal">{r.unread > BADGE_MAX ? `${BADGE_MAX}+` : r.unread} <span className={slim ? "sr-only" : undefined}>unread</span></Badge> : r.seen && !slim ? <span className="text-[13px] text-muted">Seen</span> : null}
      </span>
    </Link>
  );
}
