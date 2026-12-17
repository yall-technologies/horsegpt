import Link from "next/link";
import type { Metadata } from "next";
import { listThreads } from "@/lib/data/messages";
import { initials, timeAgo } from "@/lib/social-core";
import { Avatar, Badge, ButtonLink, EmptyState, Icon, PageHeader, cx } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage() {
  const list = await listThreads();
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Messages" sub="Private messages with other members. Separate from your chats with HorseGPT."
        action={<ButtonLink href="/messages/new" variant="primary" icon="plus" className="max-md:hidden">New message</ButtonLink>} />
      <ButtonLink href="/messages/new" variant="primary" icon="plus" className="mb-3 w-full md:hidden">New message</ButtonLink>
      {list.state === "missing" ? (
        <EmptyState icon="envelope" title="Messages aren't switched on yet"
          body="Soon you can message riders, trainers and farms. Nothing to do now." />
      ) : list.state === "error" ? (
        <LoadFailed what="your messages" href="/messages" />
      ) : list.rows.length === 0 ? (
        <EmptyState icon="envelope" title="No messages yet" body="Message a rider, trainer or farm. Riders under 18 only get messages from people they follow or share a farm team with." action={{ label: "Message someone", href: "/messages/new" }} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Conversations">
          {list.rows.map((t) => (
            <li key={t.thread_id}>
              <Link href={`/messages/${t.thread_id}`} className="flex min-h-[72px] items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">
                <Avatar initials={initials(t.other_name)} size={44} />
                <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-0.5">
                  <span className="flex items-baseline gap-2">
                    <span className={cx("min-w-0 flex-1 truncate", t.unread > 0 ? "font-bold" : "font-semibold")}>{t.other_name}</span>
                    {t.last_at && <time dateTime={t.last_at} className="shrink-0 text-[14px] text-muted">{timeAgo(t.last_at, now)}</time>}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={cx("min-w-0 flex-1 truncate text-[15px]", t.unread > 0 ? "text-ink" : "text-muted")}>
                      {t.last_body === "[attachment]" ? "Photo or file" : t.last_body ?? "No messages yet"}
                    </span>
                    {t.unread > 0 && <Badge tone="teal"><span className="num">{t.unread}</span> new</Badge>}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} className="text-muted max-md:hidden" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list.state === "ok" && (
        <p className="mt-3 text-[14.5px] text-muted">Someone you blocked doesn&rsquo;t show here. Unblock them in <Link href="/safety" className="underline">Safety</Link>.</p>
      )}
    </div>
  );
}
