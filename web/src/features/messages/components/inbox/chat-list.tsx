import type { ChatRow } from "../../domain/types";
import { ChatLine } from "./chat-line";

export function ChatList({ rows, current, slim }: { rows: ChatRow[]; current?: string; slim?: boolean }) {
  const now = new Date();
  return (
    <ul className="grid grid-cols-[minmax(0,1fr)] divide-y divide-line overflow-hidden rounded-[16px] border border-line bg-card" aria-label="Conversations">
      {rows.map((r) => <li key={r.chat}><ChatLine r={r} now={now} on={r.chat === current} slim={slim} /></li>)}
    </ul>
  );
}
