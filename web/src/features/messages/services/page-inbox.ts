import "server-only";
import { pageRows } from "./page-call";

// The page team's shared customer inbox (horsegpt.page_inbox).
export type PageInboxRow = {
  thread_id: string; customer_id: string; customer_name: string | null; last_message_at: string | null; preview: string | null; unread: number;
};

export const pageInbox = (page: string) => pageRows<PageInboxRow>("page_inbox", page);
