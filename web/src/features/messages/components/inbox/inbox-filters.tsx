import Link from "next/link";
import { Button, Icon, buttonClass } from "@core/ui";
import { ICON, QUERY_MAX } from "../../config/ui";
import type { InboxTab } from "../../domain/inbox-tabs";

export function InboxFilters({ tab, q, unread }: { tab: InboxTab; q: string; unread: boolean }) {
  const to = (o: { unread?: boolean }) => `/messages?${new URLSearchParams({ ...(tab === "chats" ? {} : { show: tab }), ...(q ? { q } : {}), ...(o.unread ? { unread: "1" } : {}) })}`;
  return (
    <div className="grid gap-3">
      <form role="search" action="/messages" className="flex gap-2">
        {tab === "chats" ? null : <input type="hidden" name="show" value={tab} />}
        <label htmlFor="chat-q" className="sr-only">Search your messages</label>
        <input id="chat-q" name="q" type="search" defaultValue={q} maxLength={QUERY_MAX} placeholder="Search names and messages" className="input min-h-12 min-w-0 flex-1" />
        <Button type="submit" aria-label="Search" size="icon" icon="search" />
      </form>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <Link href={to({ unread: !unread })} aria-current={unread ? "true" : undefined} className={buttonClass(unread ? "primary" : "secondary", "sm")}>
          {unread ? <Icon name="check" size={ICON.normal} /> : null}New only
        </Link>
        <Link href="/messages/saved" className={buttonClass("ghost", "sm")}><Icon name="bookmark" size={ICON.normal} />Saved</Link>
        <Link href="/messages/later" className={buttonClass("ghost", "sm")}><Icon name="clock" size={ICON.normal} />Send later</Link>
      </div>
    </div>
  );
}
