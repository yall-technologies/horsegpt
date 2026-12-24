import Link from "next/link";
import type { Notification } from "@/lib/data/social";
import { whoDidIt, type NotificationGroup } from "@/lib/group-notifications";
import { NOTIF_CATEGORIES, notificationHref, timeAgo } from "@/lib/social-core";
import { Badge, Icon, cx } from "@core/ui";

const ROW = "flex min-h-[72px] items-center gap-3 px-4 py-3";

// One row: a single notification, or several that say the same thing. When they open different places, the row unfolds.
export function NotificationRow({ group, now }: { group: NotificationGroup<Notification>; now: Date }) {
  const { latest: n, items, sameLink } = group;
  const k = NOTIF_CATEGORIES[n.category] ?? { label: "Update", icon: "bell" as const };
  const href = notificationHref(n.link);
  const who = whoDidIt(items);
  const inner = (
    <>
      <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line", n.read_at ? "bg-card text-muted" : "bg-side text-ink")}>
        <Icon name={k.icon} size={20} />
      </span>
      <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-0.5">
        <span className="text-[14px] font-semibold text-muted">{k.label}{items.length > 1 && ` (${items.length})`}</span>
        <span className={cx("long-text", !n.read_at && "font-semibold")}>{who && `${who}: `}{n.title}</span>
        {n.body && <span className="long-text text-[15px] text-muted">{n.body}</span>}
        <time dateTime={n.created_at} className="text-[14px] text-muted">{timeAgo(n.created_at, now)}</time>
      </span>
      {!n.read_at && <Badge tone="teal">New</Badge>}
    </>
  );
  if (!sameLink) {
    return (
      <details>
        <summary className={cx(ROW, "cursor-pointer hover:bg-soft")}>{inner}<Icon name="chevronDown" size={18} className="text-muted" /></summary>
        <ul className="grid border-t border-line bg-soft">
          {items.map((one) => (
            <li key={one.id}>
              <Link href={notificationHref(one.link)} className="flex min-h-12 items-center justify-between gap-3 px-4 pl-[72px] text-ink">
                <span className="long-text">{one.actor_name ?? one.title}</span>
                <time dateTime={one.created_at} className="shrink-0 text-[14px] text-muted">{timeAgo(one.created_at, now)}</time>
              </Link>
            </li>
          ))}
        </ul>
      </details>
    );
  }
  return href
    ? <Link href={href} className={cx(ROW, "text-ink no-underline hover:bg-soft")}>{inner}<Icon name="chevronRight" size={18} className="text-muted" /></Link>
    : <div className={ROW}>{inner}</div>;
}
