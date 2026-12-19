import type { ReactNode } from "react";
import { listInbox } from "../services/list-inbox";
import { ThreadRow } from "./thread-row";

// Laptop two-pane: my chats on the left, the open chat on the right (wide screens only; phones keep one column).
export async function ConversationLayout({ children }: { children: ReactNode }) {
  const list = await listInbox("chats", null, null);
  const now = new Date();
  return (
    <div className="xl:grid xl:grid-cols-[340px_minmax(0,1fr)] xl:items-start xl:gap-4">
      {list.state === "ok" && list.rows.length > 0 && (
        <nav aria-label="Your chats" className="sticky top-4 hidden max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-[16px] border border-line bg-card xl:block">
          <ul className="divide-y divide-line">{list.rows.map((t) => <li key={t.thread_id}><ThreadRow t={t} now={now} compact /></li>)}</ul>
        </nav>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  );
}
