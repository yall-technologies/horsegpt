import Link from "next/link";
import type { Metadata } from "next";
import { timeAgo } from "@/lib/social-core";
import { EmptyState, Icon } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { isUuid } from "../domain/is-uuid";
import { messageHistory } from "../services/message-history";

export const historyMetadata: Metadata = { title: "Earlier versions" };

// /messages/m/[id]/history: every earlier version of my edited message, oldest first.
export async function HistoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = isUuid(id) ? await messageHistory(id) : null;
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[760px] gap-3">
      <Link href="/messages" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />All messages</Link>
      <h1 className="text-[24px]">Earlier versions</h1>
      {!r || r.rows.length === 0 ? (r?.state === "error" ? <LoadFailed what="earlier versions" href={`/messages/m/${id}/history`} />
        : <EmptyState icon="clock" title="No earlier versions" body="Only the sender sees the versions of their own message." action={{ label: "Back to messages", href: "/messages" }} />)
        : (
          <ol className="grid gap-2">
            {r.rows.map((v) => (
              <li key={v.edited_at} className="grid gap-1 rounded-[14px] border border-line bg-card p-3">
                <span className="text-[13.5px] text-muted">Changed <time dateTime={v.edited_at}>{timeAgo(v.edited_at, now)}</time></span>
                <p className="whitespace-pre-line long-text">{v.old_body || "(no text)"}</p>
              </li>
            ))}
          </ol>
        )}
    </div>
  );
}
