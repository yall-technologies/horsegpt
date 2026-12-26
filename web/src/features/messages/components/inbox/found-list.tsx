import Link from "next/link";
import { timeAgo } from "@/lib/social-core";
import { scrubDm } from "../../domain/scrub-dm";
import type { FoundMessage } from "../../domain/types";

/** Messages with the words searched for. Tap one to open its chat at that message. */
export function FoundList({ rows, q }: { rows: FoundMessage[]; q: string }) {
  const now = new Date();
  return (
    <section aria-labelledby="found" className="grid gap-2">
      <h2 id="found" className="text-[19px]">Messages with &ldquo;{q}&rdquo;</h2>
      <ul className="grid divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card">
        {rows.map((m) => (
          <li key={m.id}>
            <Link href={`/messages/${m.chat}?at=${encodeURIComponent(m.created_at)}#m-${m.id}`} className="grid gap-0.5 px-4 py-3 text-ink no-underline hover:bg-soft">
              <span className="flex justify-between gap-3 text-[14px] text-muted"><span className="truncate">{m.mine ? "You" : m.sender_name} in {m.title}</span><time dateTime={m.created_at} className="shrink-0">{timeAgo(m.created_at, now)}</time></span>
              <span className="line-clamp-2 long-text" data-no-translate>{m.kind === "direct" ? scrubDm(m.body).text : m.body}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
