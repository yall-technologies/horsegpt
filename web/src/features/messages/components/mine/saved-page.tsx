import Link from "next/link";
import { EmptyState, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { timeAgo } from "@/lib/social-core";
import { scrubDm } from "../../domain/scrub-dm";
import { savedMessages } from "../../services/saved-messages";

export async function SavedPage() {
  const r = await savedMessages();
  const now = new Date();
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader title="Saved messages" sub="Only you see this list." />
      {r.state === "error" ? <LoadFailed what="your saved messages" href="/messages/saved" /> : r.rows.length === 0 ? (
        <EmptyState icon="bookmark" title="Nothing saved yet" body="Open a message's options and tap Save for yourself." action={{ label: "Open messages", href: "/messages" }} />
      ) : (
        <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
          {r.rows.map((m) => (
            <li key={m.id}>
              <Link href={`/messages/${m.chat}?at=${encodeURIComponent(m.created_at)}#m-${m.id}`} className="grid gap-0.5 px-4 py-3 text-ink no-underline hover:bg-soft">
                <span className="text-[14px] text-muted">{m.mine ? "You" : m.sender_name} in {m.title}, {timeAgo(m.created_at, now)}</span>
                <span className="line-clamp-3 long-text" data-no-translate>{scrubDm(m.body).text}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
