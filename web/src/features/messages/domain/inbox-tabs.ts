// Inbox tabs (BarnLine screen M01). Keys match horsegpt.dm_inbox_ex(p_box).
export const INBOX_TABS = [
  { key: "chats", label: "Chats" },
  { key: "groups", label: "Groups" },
  { key: "requests", label: "Requests" },
  { key: "archived", label: "Archived" },
] as const;

export type InboxTab = (typeof INBOX_TABS)[number]["key"];

export function parseInboxTab(raw: string | undefined): InboxTab {
  return INBOX_TABS.find((t) => t.key === raw)?.key ?? "chats";
}
