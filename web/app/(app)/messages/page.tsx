import Link from "next/link";
import type { Metadata } from "next";
import { listThreads } from "@/lib/data/messages";
import { initials, timeAgo } from "@/lib/social-core";
import { Avatar, Badge, ButtonLink, EmptyState, Icon, PageHeader, Tabs, cx } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "Messages" };

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ box?: string }> }) {
  const sp = await searchParams;
  const box = sp.box === "requests" ? "requests" : "inbox";
  const [list, requests] = await Promise.all([listThreads(box), box === "requests" ? null : listThreads("requests")]);
  const reqCount = box === "requests" ? list.rows.length : requests?.rows.length ?? 0;
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Messages" sub="Private messages with other members. Separate from your chats with HorseGPT."
        action={<ButtonLink href="/messages/new" variant="primary" icon="plus" className="max-md:hidden">New message</ButtonLink>} />
      <ButtonLink href="/messages/new" variant="primary" icon="plus" className="mb-2 w-full md:hidden">New message</ButtonLink>
      <Tabs label="Message boxes" current={box} items={[
        { key: "inbox", label: "Messages", href: "/messages" },
        { key: "requests", label: reqCount ? `Requests (${reqCount})` : "Requests", href: "/messages?box=requests" },
      ]} />
      {box === "requests" && list.state === "ok" && (
        <p className="mb-3 flex gap-3 rounded-[14px] border border-line bg-side px-4 py-3 text-[15.5px]">
          <Icon name="shield" className="mt-0.5 text-teal-dark" />
          <span>Messages from people you don&rsquo;t follow wait here. They can&rsquo;t see whether you read them. Accept to reply, or decline, block or report.</span>
        </p>
      )}
      {list.state === "missing" ? (
        <EmptyState icon="envelope" title="Messages aren't switched on yet"
          body="Soon you can message riders, trainers and farms you follow. Nothing to do now." />
      ) : list.state === "error" ? (
        <LoadFailed what="your messages" href={box === "requests" ? "/messages?box=requests" : "/messages"} />
      ) : list.rows.length === 0 ? (
        box === "requests"
          ? <EmptyState icon="shield" title="No message requests" body="When someone you don't follow messages you, it waits here until you say yes." />
          : <EmptyState icon="envelope" title="No messages yet" body="Message a rider, trainer or farm. People who don't follow you get it as a request first." action={{ label: "Message someone", href: "/messages/new" }} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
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
                      {t.blocked ? "You blocked this member" : `${t.last_from_me ? "You: " : ""}${t.last_body ?? ""}`}
                    </span>
                    {t.status === "sent_request" && <Badge>Waiting</Badge>}
                    {t.unread > 0 && <Badge tone="teal"><span className="num">{t.unread}</span> new</Badge>}
                  </span>
                </span>
                <Icon name="chevronRight" size={18} className="text-muted max-md:hidden" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {box === "inbox" && reqCount > 0 && list.state === "ok" && (
        <Link href="/messages?box=requests" className="mt-3 inline-flex min-h-12 items-center font-semibold">
          {reqCount === 1 ? "1 message request is waiting" : `${reqCount} message requests are waiting`}
        </Link>
      )}
    </div>
  );
}
