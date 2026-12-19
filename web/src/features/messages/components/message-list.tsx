import Link from "next/link";
import { timeAgo } from "@/lib/social-core";
import { cx } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { deleteMessageAction } from "../actions/delete-message-action";
import type { Message } from "../services/list-messages";
import { ReportButton } from "./report-button";
import { MessageAttachments } from "./message-attachments";

// The bubbles of one conversation, oldest first, with older/newest paging. In a 1:1 chat `otherName` names the other
// member and "Read" shows under your last message; in a group or team chat (otherName null) each bubble shows its sender.
export function MessageList({ threadId, rows, page, before, otherName, otherReadAt, empty, links }: {
  threadId: string; rows: Message[]; page: number; before: string | null; otherName: string | null;
  otherReadAt: string | null; empty: string; links: Map<string, string>;
}) {
  const now = new Date();
  const first = rows[0];
  const lastMineAt = [...rows].reverse().find((m) => m.from_me)?.sent_at ?? null;
  return (
    <>
      {rows.length >= page && first && (
        <Link href={`/messages/${threadId}?before=${encodeURIComponent(first.sent_at)}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Show older messages</Link>
      )}
      {before && <Link href={`/messages/${threadId}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Back to the newest</Link>}
      {rows.length === 0 ? <p className="py-8 text-center text-muted">{empty}</p> : (
        <ol className="grid gap-2">
          {rows.map((m) => {
            const lastMine = m.from_me && m.sent_at === lastMineAt;
            const read = lastMine && otherName && otherReadAt && otherReadAt >= m.sent_at;
            const who = m.from_me ? "You" : otherName ?? m.sender_name;
            return (
              <li key={m.id} className={cx("flex", m.from_me ? "justify-end" : "justify-start")}>
                <div className={cx("grid max-w-[85%] gap-1 md:max-w-[70%]", m.from_me && "justify-items-end")}>
                  {!otherName && !m.from_me && <span className="px-1 text-[13.5px] font-semibold text-muted">{m.sender_name}</span>}
                  <div className={cx("grid gap-2 rounded-[18px] border px-4 py-2.5 text-[16.5px]",
                    m.from_me ? "rounded-br-[6px] border-line bg-side" : "rounded-bl-[6px] border-line bg-card")}>
                    <span className="sr-only">{who}: </span>
                    {m.body && <p className="whitespace-pre-line long-text">{m.body}</p>}
                    <MessageAttachments files={m.attachments} links={links} transcript={m.transcript} />
                  </div>
                  {m.hidden && <p className="px-1 text-[13.5px] text-gold-ink">Hidden by an admin. Others can&rsquo;t see it.</p>}
                  <div className="flex flex-wrap items-center gap-1 px-1 text-[13.5px] text-muted">
                    <time dateTime={m.sent_at}>{timeAgo(m.sent_at, now)}</time>
                    {lastMine && otherName && <span>{read ? " · Read" : " · Sent"}</span>}
                    {m.from_me ? (
                      <form action={deleteMessageAction}>
                        <input type="hidden" name="message" value={m.id} /><input type="hidden" name="thread" value={threadId} />
                        <ConfirmButton label="Delete" confirmLabel="Tap again to delete for everyone" className="inline-flex min-h-11 items-center rounded-[10px] px-2 font-semibold text-muted hover:bg-soft" />
                      </form>
                    ) : (
                      <ReportButton kind="message" id={m.id} what="this message" compact />
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
