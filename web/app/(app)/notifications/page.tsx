import Link from "next/link";
import type { Metadata } from "next";
import { listNotifications, type Notification } from "@/lib/data/social";
import { readAllAction } from "@/lib/data/social-actions";
import { ACTION_CATEGORIES, NOTIF_CATEGORIES, notificationHref, timeAgo } from "@/lib/social-core";
import { Badge, Button, EmptyState, Icon, PageHeader, Tabs, cx } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";
import { UnreadSync } from "@/components/social/unread-sync";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const sp = await searchParams;
  const show = sp.show === "unread" ? "unread" : "all";
  const all = await listNotifications();
  const now = new Date();
  const rows = show === "unread" ? all.rows.filter((n) => !n.read_at) : all.rows;
  const unread = all.rows.filter((n) => !n.read_at).length;
  const needs = rows.filter((n) => ACTION_CATEGORIES.has(n.category) && !n.read_at);
  const rest = rows.filter((n) => !needs.includes(n));
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Notifications" sub={<>Messages, follows, comments, tags and safety. <Link href="/notifications/settings" className="underline">Choose what you get</Link>.</>}
        action={unread > 0
          ? <form action={readAllAction}><Button type="submit" icon="check">Mark all as read</Button></form>
          : all.state === "ok" && all.rows.length > 0 ? <p role="status" className="inline-flex min-h-11 items-center gap-1.5 text-[15px] text-muted"><Icon name="check" size={18} />All read</p> : undefined} />
      {all.state === "ok" && <UnreadSync count={unread} />}
      <Tabs label="Which notifications" current={show} items={[
        { key: "all", label: "All", href: "/notifications" },
        { key: "unread", label: unread ? `Unread (${unread})` : "Unread", href: "/notifications?show=unread" },
      ]} />
      {all.state === "missing" ? (
        <EmptyState icon="bell" title="Notifications aren't switched on yet" body="You'll see new followers, comments, tags and messages here." />
      ) : all.state === "error" ? (
        <LoadFailed what="your notifications" href="/notifications" />
      ) : rows.length === 0 ? (
        show === "unread"
          ? <EmptyState icon="check" title="You're all caught up" body="Nothing new since you last looked." action={{ label: "See all notifications", href: "/notifications" }} />
          : <EmptyState icon="bell" title="No notifications yet" body="When someone follows you, comments, or tags you, it shows here." action={{ label: "Go to the feed", href: "/feed" }} />
      ) : (
        <div className="grid gap-6">
          {needs.length > 0 && <Group title="Needs a look" items={needs} now={now} id="needs" />}
          {rest.length > 0 && <Group title={needs.length ? "Everything else" : "Latest"} items={rest} now={now} id="rest" />}
        </div>
      )}
    </div>
  );
}

function Group({ title, items, now, id }: { title: string; items: Notification[]; now: Date; id: string }) {
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id}>{title}</h2>
      <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
        {items.map((n) => {
          const k = NOTIF_CATEGORIES[n.category] ?? { label: "Update", icon: "bell" as const };
          const href = notificationHref(n.link);
          const who = n.actor_name ? `${n.actor_name}: ` : "";
          const inner = (
            <>
              <span className={cx("grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line", n.read_at ? "bg-card text-muted" : "bg-side text-ink")}>
                <Icon name={k.icon} size={20} />
              </span>
              <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-0.5">
                <span className="text-[14px] font-semibold text-muted">{k.label}</span>
                <span className={cx("long-text", !n.read_at && "font-semibold")}>{who}{n.title}</span>
                {n.body && <span className="long-text text-[15px] text-muted">{n.body}</span>}
                <time dateTime={n.created_at} className="text-[14px] text-muted">{timeAgo(n.created_at, now)}</time>
              </span>
              {!n.read_at && <Badge tone="teal">New</Badge>}
              {href && <Icon name="chevronRight" size={18} className="text-muted" />}
            </>
          );
          return (
            <li key={n.id}>
              {href
                ? <Link href={href} className="flex min-h-[72px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">{inner}</Link>
                : <div className="flex min-h-[72px] items-center gap-3 px-4 py-3">{inner}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
