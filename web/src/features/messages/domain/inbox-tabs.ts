import type { ChatKind } from "./types";

// The rows of the inbox. "Chats" holds everything that isn't a request or put away.
export const INBOX_TABS = [
  { key: "chats", label: "Chats" }, { key: "groups", label: "Groups" }, { key: "pages", label: "Pages" },
  { key: "requests", label: "Requests" }, { key: "updates", label: "Updates" }, { key: "archived", label: "Archived" },
] as const;
export type InboxTab = (typeof INBOX_TABS)[number]["key"];
export const tabOf = (v?: string): InboxTab => INBOX_TABS.find((t) => t.key === v)?.key ?? "chats";

export function inboxView(tab: InboxTab): { box: "main" | "requests" | "archived"; kind: ChatKind | null } {
  const box = tab === "requests" || tab === "archived" ? tab : "main";
  return { box, kind: tab === "groups" ? "group" : tab === "pages" ? "page" : null };
}
