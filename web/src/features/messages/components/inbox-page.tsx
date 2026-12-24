import Link from "next/link";
import { Badge, ButtonLink, EmptyState, PageHeader, cx } from "@core/ui";
import { listThreads } from "@/lib/data/messages";
import { timeAgo } from "@/lib/social-core";
import { getMe } from "@core/supabase/server";
import { loadThreads } from "../services/load-threads";
import { loadChatMark } from "../services/load-chat-mark";
import { ChatCatchUp } from "./chat-catch-up";
import { memberLabel } from "../services/member-label";

export async function InboxPage() {
  const me = await getMe();
  const shown = await loadChatMark(null);
  const list = await listThreads();
  const barn = await loadThreads();
  const barnRows = await Promise.all(barn.map(async (t) => {
    const other = t.member_a === me?.userId ? t.member_b : t.member_a;
    return { id: t.id, name: await memberLabel(other), at: t.created_at };
  }));
  const now = new Date();
  const empty = (list.state !== "ok" || list.rows.length === 0) && barnRows.length === 0;
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Messages" sub="Private messages with other members. BarnLine scrubs phone numbers and emails; dates stay."
        action={<ButtonLink href="/messages/new" variant="primary">New message</ButtonLink>} />
      <ChatCatchUp shown={shown} />
      {empty ? (
        <EmptyState icon="envelope" title="No messages yet" body="Message a rider, trainer or farm." action={{ label: "New message", href: "/messages/new" }} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Conversations">
          {barnRows.map((t) => (
            <li key={t.id}>
              <Link href={`/messages/${t.id}`} className="flex min-h-12 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">
                <span className="grid min-w-0 flex-1">
                  <span className="truncate font-semibold">{t.name}</span>
                  <span className="text-[14px] text-muted">BarnLine</span>
                </span>
              </Link>
            </li>
          ))}
          {list.state === "ok" ? list.rows.map((t) => (
            <li key={t.thread_id}>
              <Link href={`/messages/${t.thread_id}`} className="flex min-h-12 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft">
                <span className="grid min-w-0 flex-1">
                  <span className={cx("truncate", t.unread > 0 ? "font-bold" : "font-semibold")}>{t.other_name}</span>
                  <span className="truncate text-[15px] text-muted">{t.last_body ?? "No messages yet"}</span>
                  {t.last_at ? <time dateTime={t.last_at} className="text-[14px] text-muted">{timeAgo(t.last_at, now)}</time> : null}
                </span>
                {t.unread > 0 ? <Badge tone="teal">{t.unread} new</Badge> : null}
              </Link>
            </li>
          )) : null}
        </ul>
      )}
    </div>
  );
}
