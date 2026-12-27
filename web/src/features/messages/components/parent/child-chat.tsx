import Link from "next/link";
import { EmptyState, ErrorState } from "@core/ui";
import { childMessages } from "../../services/child-messages";
import { liveNumbers } from "@core/policy/live";
import { MessageText } from "../message/message-text";
import { Files } from "../message/files";
import { LocalTime } from "../parts/local-time";

/** One of a child's chats, read only, with removed and changed messages kept visible to the parent. */
export async function ChildChat({ teen, name, chat, before }: { teen: string; name: string; chat: string; before: string | null }) {
  const { messages_shown_at_once: shown } = await liveNumbers(["messages_shown_at_once"]);
  const msgs = await childMessages(teen, chat, before, shown);
  if (msgs.state === "error") return <ErrorState title="Messages didn't load" body="Reload the page to try again." />;
  const first = msgs.rows[0];
  if (!first) return <EmptyState icon="chat" title={before ? "No older messages" : "No messages in this chat"} />;
  const here = `/parent/${teen}/messages/${chat}`;
  return (
    <div className="grid gap-2">
      {msgs.rows.length >= shown ? <Link href={`${here}?before=${encodeURIComponent(first.created_at)}`} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Show older messages</Link> : null}
      <ol className="grid gap-2">
        {msgs.rows.map((m) => (
          <li key={m.id} className={`grid max-w-[88%] gap-1 rounded-[14px] border px-4 py-3 ${m.from_teen ? "justify-self-end border-line bg-side" : "justify-self-start border-line bg-card"}`}>
            <span className="text-[14px] text-muted">{m.from_teen ? name : m.sender_name}, <LocalTime iso={m.created_at} show="due" />{m.removed ? ", removed" : ""}{m.edited_at ? ", changed" : ""}</span>
            {m.attachments.length ? <Files files={m.attachments} /> : null}
            {m.card ? <p className="font-semibold">Shared: {m.card.title}</p> : null}
            {m.body ? <MessageText body={m.body} /> : null}
            {m.earlier.map((old, i) => <p key={i} className="border-l-[3px] border-line pl-2 text-[14.5px] text-muted long-text">Before: {old}</p>)}
          </li>
        ))}
      </ol>
      {before ? <Link href={here} className="inline-flex min-h-12 items-center justify-self-center font-semibold">Back to the newest</Link> : null}
    </div>
  );
}
