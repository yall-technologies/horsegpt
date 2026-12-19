import Link from "next/link";
import type { Metadata } from "next";
import { timeAgo } from "@/lib/social-core";
import { EmptyState, Icon } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { searchMessages } from "../services/search-messages";
import { KIND_LABEL } from "../domain/thread-kind";

export const searchMetadata: Metadata = { title: "Search messages" };
const MIN_CHARS = 2;

// /messages/search: find words in my conversations, voice messages included. Results open the conversation.
export async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim();
  const hits = q.length >= MIN_CHARS ? await searchMessages(q) : null;
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>
      <h1 className="text-[24px]">Search messages</h1>
      <form role="search" className="flex gap-2">
        <label htmlFor="msg-q" className="sr-only">Words to find</label>
        <input id="msg-q" name="q" defaultValue={q} placeholder="Coggins, trailer, Saturday…" className="input min-h-12 flex-1 text-[16.5px]" />
        <button type="submit" className="btn btn-primary min-h-12"><Icon name="search" size={18} />Search</button>
      </form>
      {!hits ? <p className="text-muted">Type two letters or more. Only your own conversations are searched.</p>
        : hits.state === "error" ? <LoadFailed what="search" href={`/messages/search?q=${encodeURIComponent(q)}`} />
        : hits.rows.length === 0 ? <EmptyState icon="search" title="Nothing found" body={`No messages with "${q}".`} />
        : (
          <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Results">
            {hits.rows.map((h) => (
              <li key={h.message_id}>
                <Link href={`/messages/${h.thread_id}`} className="grid min-h-[64px] gap-0.5 px-4 py-3 text-ink no-underline hover:bg-soft">
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 truncate font-semibold">{h.title || KIND_LABEL[h.kind]}</span>
                    <time dateTime={h.created_at} className="text-[14px] text-muted">{timeAgo(h.created_at, now)}</time>
                  </span>
                  <span className="truncate text-[15px] text-muted">{h.mine ? "You: " : ""}{h.snippet}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
