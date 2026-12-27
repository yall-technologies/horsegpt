import { EmptyState } from "@core/ui";
import type { InboxTab } from "../../domain/inbox-tabs";

const NEW = { label: "New message", href: "/messages/new" };
const WORDS: Record<Exclude<InboxTab, "updates">, { title: string; body: string; action?: { label: string; href: string } }> = {
  chats: { title: "No messages yet", body: "Message a rider, trainer or farm.", action: NEW },
  groups: { title: "No group chats yet", body: "Start one for your crew, or join a group and its chat shows here.", action: { label: "New group chat", href: "/messages/new/group" } },
  pages: { title: "No messages with pages yet", body: "Write to a farm or business from its page, and the chat shows here.", action: { label: "Find a page", href: "/profiles" } },
  requests: { title: "No message requests", body: "When someone you don't know writes to you, it waits here until you accept." },
  archived: { title: "Nothing archived", body: "Archive a chat to put it away. It comes back when someone writes." },
};
export function NoChats({ tab, filtered, off }: { tab: Exclude<InboxTab, "updates">; filtered: boolean; off?: boolean }) {
  if (off) return <EmptyState icon="envelope" title="Messages aren't switched on yet" body="Nothing was lost. Try again later." />;
  if (filtered) return <EmptyState icon="search" title="No chats match" body="Try another name or word." action={{ label: "Clear search", href: tab === "chats" ? "/messages" : `/messages?show=${tab}` }} />;
  return <EmptyState icon="envelope" {...WORDS[tab]} />;
}
