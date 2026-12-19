// Inbox filters for everyone (BarnLine M28). Keys match horsegpt.dm_inbox_view(p_filter); "spam" opens the Spam folder.
export const INBOX_FILTERS = [
  { key: "unread", label: "Unread" },
  { key: "unanswered", label: "Unanswered" },
  { key: "followers", label: "Followers" },
  { key: "verified", label: "Verified" },
  { key: "spam", label: "Spam" },
] as const;
export type InboxFilter = (typeof INBOX_FILTERS)[number]["key"];

export const parseInboxFilter = (raw: string | undefined): InboxFilter | null => INBOX_FILTERS.find((f) => f.key === raw)?.key ?? null;
