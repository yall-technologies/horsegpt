import { ButtonLink, PageHeader, Tabs } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { QUERY_MAX, SEARCH_MIN } from "../../config/ui";
import { INBOX_TABS, inboxView, tabOf } from "../../domain/inbox-tabs";
import { chatCounts } from "../../services/chat-counts";
import { findMessages } from "../../services/find-messages";
import { listChats } from "../../services/list-chats";
import { myPages } from "../../services/my-pages";
import { sendDue } from "../../services/send-due";
import { ChatList } from "./chat-list";
import { FoundList } from "./found-list";
import { InboxFilters } from "./inbox-filters";
import { MyPages } from "./my-pages";
import { NoChats } from "./no-chats";
import { UpdatesList } from "../pages/updates-list";
import { WaitingLine } from "./waiting-line";

type Search = { show?: string; q?: string; unread?: string };

export async function InboxPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const tab = tabOf(sp.show);
  const q = (sp.q ?? "").trim().slice(0, QUERY_MAX);
  const unread = sp.unread === "1";
  await sendDue();
  const [counts, list, found, pages] = await Promise.all([
    chatCounts(), tab === "updates" ? null : listChats({ ...inboxView(tab), q, unread }), q.length >= SEARCH_MIN ? findMessages(q) : null, tab === "pages" ? myPages() : [],
  ]);
  const items = INBOX_TABS.map((t) => ({ key: t.key, href: t.key === "chats" ? "/messages" : `/messages?show=${t.key}`, label: t.key === "requests" && counts.requests ? `${t.label} (${counts.requests})` : t.label }));
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title="Messages" action={
        <div className="flex gap-2">
          <ButtonLink href="/messages/settings" variant="ghost" size="icon" icon="settings" aria-label="Message settings" />
          <ButtonLink href="/messages/new" variant="primary" icon="plus">New message</ButtonLink>
        </div>} />
      <WaitingLine />
      <Tabs label="Kinds of messages" items={items} current={tab} />
      {tab === "updates" ? <UpdatesList /> : (
        <div className="grid gap-4">
          <InboxFilters tab={tab} q={q} unread={unread} />
          {pages.length > 0 && !q ? <MyPages pages={pages} /> : null}
          {list?.state === "error" ? <LoadFailed what="your messages" href="/messages" />
            : list?.rows.length ? <ChatList rows={list.rows} /> : <NoChats tab={tab} filtered={Boolean(q) || unread} off={list?.state === "missing"} />}
          {found?.rows.length ? <FoundList rows={found.rows} q={q} /> : null}
        </div>
      )}
    </div>
  );
}
