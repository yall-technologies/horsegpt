import Link from "next/link";
import { cx } from "@core/ui";
import { INBOX_FILTERS, type InboxFilter } from "../domain/inbox-filter";
import type { Folder } from "../services/folders-list";

// Filter chips under the inbox tabs (Unread, Unanswered, Followers, Verified, Spam) and my folders, free for everyone.
export function InboxFilters({ filter, folder, folders }: { filter: InboxFilter | null; folder: string | null; folders: Folder[] }) {
  const chip = (on: boolean) => cx("inline-flex min-h-11 items-center rounded-full border px-3 text-[14.5px] font-semibold", on ? "border-teal bg-soft" : "border-line bg-card");
  return (
    <nav aria-label="Filters and folders" className="flex flex-wrap gap-2 py-2">
      {INBOX_FILTERS.map((f) => (
        <Link key={f.key} href={filter === f.key ? "/messages" : `/messages?filter=${f.key}`} aria-current={filter === f.key ? "page" : undefined} className={chip(filter === f.key)}>{f.label}</Link>
      ))}
      {folders.map((f) => (
        <Link key={f.id} href={folder === f.id ? "/messages" : `/messages?folder=${f.id}`} aria-current={folder === f.id ? "page" : undefined} className={chip(folder === f.id)}>
          {f.name} <span className="num ml-1 text-muted">{f.chats}</span></Link>
      ))}
      <Link href="/messages/folders" className={chip(false)}>Folders</Link>
    </nav>
  );
}
