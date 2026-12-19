import Link from "next/link";
import type { Metadata } from "next";
import { timeAgo } from "@/lib/social-core";
import { EmptyState, Icon } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { listSaved } from "../services/list-saved";
import { messageToolAction } from "../actions/message-tool-action";

export const savedMetadata: Metadata = { title: "Saved messages" };

// /messages/saved: messages I saved from any conversation, newest first. Only I see this list.
export async function SavedPage({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const b = (await searchParams).before;
  const before = b && !Number.isNaN(Date.parse(b)) ? b : null;
  const r = await listSaved(before);
  const now = new Date();
  const last = r.rows.at(-1);
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>
      <h1 className="text-[24px]">Saved messages</h1>
      <p className="text-muted">Only you see this list.</p>
      {r.state === "error" ? <LoadFailed what="saved messages" href="/messages/saved" />
        : r.rows.length === 0 ? <EmptyState icon="bookmark" title="Nothing saved yet" body="Open a message's actions and tap Save to keep it here." action={{ label: "Back to messages", href: "/messages" }} />
        : (
          <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Saved">
            {r.rows.map((s) => (
              <li key={s.message_id} className="flex items-start gap-2 p-3">
                <Link href={`/messages/${s.thread_id}#m-${s.message_id}`} className="grid min-h-12 flex-1 gap-0.5 no-underline">
                  <span className="text-[13.5px] font-semibold text-muted">{s.sender_name} · <time dateTime={s.created_at}>{timeAgo(s.created_at, now)}</time></span>
                  <span className="line-clamp-3 text-ink">{s.body || "A file"}</span>
                </Link>
                <form action={messageToolAction}>
                  <input type="hidden" name="message" value={s.message_id} /><input type="hidden" name="tool" value="save" />
                  <input type="hidden" name="on" value="0" />
                  <button type="submit" className="btn btn-ghost min-h-12" aria-label="Remove from Saved"><Icon name="close" size={18} /></button>
                </form>
              </li>
            ))}
          </ul>
        )}
      {last && r.rows.length > 0 && <Link href={`/messages/saved?before=${encodeURIComponent(last.saved_at)}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Older</Link>}
    </div>
  );
}
