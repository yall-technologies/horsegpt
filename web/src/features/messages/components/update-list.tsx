import { timeAgo } from "@/lib/social-core";
import type { Message } from "../services/list-messages";
import type { PageReach } from "../services/page-reach";

// A page's updates, newest first. The page team also sees how many followers each one reached.
export function UpdateList({ rows, reach, empty }: { rows: Message[]; reach?: PageReach[]; empty: string }) {
  const now = new Date();
  const by = new Map((reach ?? []).map((r) => [r.message_id, r]));
  if (rows.length === 0) return <p className="py-8 text-center text-muted">{empty}</p>;
  return (
    <ol className="grid gap-2" aria-label="Updates">
      {[...rows].reverse().map((m) => {
        const r = by.get(m.id);
        return (
          <li key={m.id} className="grid gap-1 rounded-[16px] border border-line bg-card px-4 py-3">
            <p className="whitespace-pre-line text-[16.5px] long-text">{m.body || "Photo or file"}</p>
            <p className="text-[13.5px] text-muted">
              <time dateTime={m.sent_at}>{timeAgo(m.sent_at, now)}</time>
              {reach && <> · {m.sender_name}</>}
              {r && <> · reached <span className="num">{r.in_app_count}</span> in the app{r.text_count > 0 && <>, <span className="num">{r.text_count}</span> by text</>}</>}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
