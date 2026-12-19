import Link from "next/link";
import type { Metadata } from "next";
import { listInbox } from "../services/list-inbox";
import { INBOX_TABS, parseInboxTab, type InboxTab } from "../domain/inbox-tabs";
import { ButtonLink, EmptyState, PageHeader, Tabs } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { ThreadRow } from "./thread-row";

export const inboxMetadata: Metadata = { title: "Messages" };

const EMPTY: Record<InboxTab, { title: string; body: string }> = {
  chats: { title: "No messages yet", body: "Message a rider, trainer or farm." },
  groups: { title: "No group chats yet", body: "Group and team chats show here once you write in one." },
  requests: { title: "No message requests", body: "Messages from people you don't know yet wait here until you answer." },
  archived: { title: "Nothing archived", body: "Archive a conversation to tidy your inbox. New messages still reach you." },
};

export async function InboxPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const tab = parseInboxTab((await searchParams).tab);
  const list = await listInbox(tab);
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      <PageHeader title="Messages" sub="Private messages with other members. Separate from your chats with HorseGPT."
        action={<span className="flex flex-wrap gap-2"><ButtonLink href="/messages/search" variant="secondary" icon="search">Search</ButtonLink>
          <ButtonLink href="/messages/saved" variant="secondary" icon="bookmark">Saved</ButtonLink>
          <ButtonLink href="/messages/scheduled" variant="secondary" icon="clock">Scheduled</ButtonLink>
          <ButtonLink href="/messages/c" variant="secondary" icon="profiles">Communities</ButtonLink>
          <ButtonLink href="/messages/checkin" variant="secondary" icon="shield">Check In</ButtonLink>
          <ButtonLink href="/messages/settings" variant="ghost" icon="settings">Settings</ButtonLink>
          <ButtonLink href="/messages/new" variant="primary" icon="plus" className="max-md:hidden">New message</ButtonLink></span>} />
      <ButtonLink href="/messages/new" variant="primary" icon="plus" className="mb-3 w-full md:hidden">New message</ButtonLink>
      <Tabs label="Message folders" current={tab}
        items={INBOX_TABS.map((t) => ({ key: t.key, label: t.label, href: t.key === "chats" ? "/messages" : `/messages?tab=${t.key}` }))} />
      {list.state === "missing" ? (
        <EmptyState icon="envelope" title="Messages aren't switched on yet" body="Soon you can message riders, trainers and farms. Nothing to do now." />
      ) : list.state === "error" ? (
        <LoadFailed what="your messages" href="/messages" />
      ) : list.rows.length === 0 ? (
        <EmptyState icon="envelope" title={EMPTY[tab].title} body={EMPTY[tab].body}
          action={tab === "chats" ? { label: "Message someone", href: "/messages/new" } : undefined} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Conversations">
          {list.rows.map((t) => <li key={t.thread_id}><ThreadRow t={t} now={now} /></li>)}
        </ul>
      )}
      {list.state === "ok" && (
        <p className="mt-3 text-[14.5px] text-muted">Someone you blocked doesn&rsquo;t show here. Unblock them in <Link href="/safety" className="underline">Safety</Link>.</p>
      )}
    </div>
  );
}
