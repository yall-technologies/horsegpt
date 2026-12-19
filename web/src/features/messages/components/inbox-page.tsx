import Link from "next/link";
import type { Metadata } from "next";
import { listInbox } from "../services/list-inbox";
import { INBOX_TABS, parseInboxTab, type InboxTab } from "../domain/inbox-tabs";
import { ButtonLink, EmptyState, PageHeader, Tabs } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { ThreadRow } from "./thread-row";
import { InboxFilters } from "./inbox-filters";
import { IdentitySwitch } from "./identity-switch";
import { parseInboxFilter } from "../domain/inbox-filter";
import { isUuid } from "../domain/is-uuid";
import { foldersList } from "../services/folders-list";
import { switchOn } from "../services/switch-on";
import { myIdentity } from "../services/my-identity";
import { SealedKeySetup } from "./sealed-key-setup";
import { NotesRow } from "./notes-row";
import { BirthdayNudges } from "./birthday-nudges";
import { comeBackReads } from "../services/come-back-reads";

export const inboxMetadata: Metadata = { title: "Messages" };

const EMPTY: Record<InboxTab, { title: string; body: string }> = {
  chats: { title: "No messages yet", body: "Message a rider, trainer or farm." },
  groups: { title: "No group chats yet", body: "Group and team chats show here once you write in one." },
  requests: { title: "No message requests", body: "Messages from people you don't know yet wait here until you answer." },
  archived: { title: "Nothing archived", body: "Archive a conversation to tidy your inbox. New messages still reach you." },
};

export async function InboxPage({ searchParams }: { searchParams: Promise<{ tab?: string; filter?: string; folder?: string }> }) {
  const sp = await searchParams;
  const tab = parseInboxTab(sp.tab);
  const filter = parseInboxFilter(sp.filter);
  const folder = sp.folder && isUuid(sp.folder) ? sp.folder : null;
  const [list, foldersOn, sealedOn, me] = await Promise.all([listInbox(tab, filter, folder), switchOn("messages_folders_on"), switchOn("messages_sealed_chats_on"), myIdentity()]);
  const folders = foldersOn ? await foldersList() : [];
  const { streaks } = await comeBackReads({ streaks: list.rows.map((r) => r.thread_id) });
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[760px] gap-1">
      {sealedOn && me && <SealedKeySetup me={me.id} />}
      <PageHeader title="Messages" sub="Private messages with other members. Separate from your chats with HorseGPT."
        action={<span className="flex flex-wrap gap-2"><ButtonLink href="/messages/search" variant="secondary" icon="search">Search</ButtonLink>
          <ButtonLink href="/messages/saved" variant="secondary" icon="bookmark">Saved</ButtonLink>
          <ButtonLink href="/messages/scheduled" variant="secondary" icon="clock">Scheduled</ButtonLink>
          <ButtonLink href="/messages/c" variant="secondary" icon="profiles">Communities</ButtonLink>
          <ButtonLink href="/messages/checkin" variant="secondary" icon="shield">Check In</ButtonLink>
          <ButtonLink href="/messages/settings" variant="ghost" icon="settings">Settings</ButtonLink>
          <ButtonLink href="/messages/new" variant="primary" icon="plus" className="max-md:hidden">New message</ButtonLink></span>} />
      <ButtonLink href="/messages/new" variant="primary" icon="plus" className="mb-3 w-full md:hidden">New message</ButtonLink>
      <IdentitySwitch />
      {tab === "chats" && !filter && !folder && <><NotesRow /><BirthdayNudges /></>}
      <Tabs label="Message folders" current={tab}
        items={INBOX_TABS.map((t) => ({ key: t.key, label: t.label, href: t.key === "chats" ? "/messages" : `/messages?tab=${t.key}` }))} />
      {foldersOn && <InboxFilters filter={filter} folder={folder} folders={folders} />}
      {list.state === "missing" ? (
        <EmptyState icon="envelope" title="Messages aren't switched on yet" body="Soon you can message riders, trainers and farms. Nothing to do now." />
      ) : list.state === "error" ? (
        <LoadFailed what="your messages" href="/messages" />
      ) : list.rows.length === 0 ? (
        <EmptyState icon="envelope" title={filter || folder ? "Nothing here" : EMPTY[tab].title} body={filter || folder ? "No chats match. Pick another filter or folder." : EMPTY[tab].body}
          action={tab === "chats" ? { label: "Message someone", href: "/messages/new" } : undefined} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Conversations">
          {list.rows.map((t) => <li key={t.thread_id}><ThreadRow t={t} now={now} streak={streaks.get(t.thread_id)} /></li>)}
        </ul>
      )}
      {list.state === "ok" && (
        <p className="mt-3 text-[14.5px] text-muted">Someone you blocked doesn&rsquo;t show here. Unblock them in <Link href="/safety" className="underline">Safety</Link>.</p>
      )}
    </div>
  );
}
