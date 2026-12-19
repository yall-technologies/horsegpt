import Link from "next/link";
import { Icon } from "@core/ui";
import { listPins } from "../services/list-pins";

// Pinned messages at the top of a conversation; each one jumps to the message when it's on this page.
export async function PinnedBar({ threadId }: { threadId: string }) {
  const pins = (await listPins(threadId)).rows;
  if (pins.length === 0) return null;
  return (
    <details className="rounded-[14px] border border-line bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-semibold">
        <Icon name="pin" size={18} /><span className="num">{pins.length}</span> pinned
        <span className="truncate font-normal text-muted">· {pins[0]?.body}</span>
      </summary>
      <ol className="grid gap-1 px-2 pb-2">
        {pins.map((p) => (
          <li key={p.id}>
            <Link href={`#m-${p.id}`} className="grid min-h-12 rounded-[10px] px-2 py-1.5 hover:bg-soft">
              <span className="text-[13.5px] font-semibold text-muted">{p.sender_name}</span>
              <span className="line-clamp-2">{p.body || "A file"}</span>
            </Link>
          </li>
        ))}
      </ol>
    </details>
  );
}
