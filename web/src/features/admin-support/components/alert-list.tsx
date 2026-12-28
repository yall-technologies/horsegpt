import Link from "next/link";
import { Badge, Card } from "@core/ui";
import { alertWords } from "../domain/evening-report";
import type { AlertRow } from "../server/watch";
import { AlertSeenButton } from "./alert-seen-button";
import { when } from "./bits";

export function AlertList({ rows }: { rows: AlertRow[] }) {
  return (
    <ul className="grid gap-3">
      {rows.map((a) => {
        const { text, href } = alertWords(a.period_key, a.message);
        return (
          <li key={a.id}>
            <Card className="grid justify-items-start gap-2">
              <Badge tone={a.ack_at ? "neutral" : "warn"}>{a.ack_at ? "Seen" : "Not seen yet"}</Badge>
              <p className="long-text font-semibold">{text}</p>
              <p className="text-[14px] text-muted">{when(a.created_at)}{a.ack_at ? `. Marked seen ${when(a.ack_at)}.` : ""}</p>
              {href && <Link href={href} className="inline-flex min-h-11 items-center text-[15px] font-semibold" aria-label={`Go fix it: ${text}`}>Go fix it</Link>}
              {!a.ack_at && <AlertSeenButton id={a.id} what={text} />}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
