import Link from "next/link";
import { cx } from "@core/ui";
import type { ChatObject, Poll } from "../domain/chat-object";
import { objectToolAction } from "../actions/object-tool-action";

const PERCENT = 100;
const hid = (threadId: string, id: string, tool: string) => (
  <><input type="hidden" name="thread" value={threadId} /><input type="hidden" name="id" value={id} /><input type="hidden" name="tool" value={tool} /></>
);

function PollView({ threadId, messageId, p }: { threadId: string; messageId: string; p: Poll }) {
  const total = Math.max(1, p.options.reduce((n, o) => n + o.votes, 0));
  return (
    <form action={objectToolAction} className="grid gap-1.5">
      {hid(threadId, messageId, "vote")}
      <p className="text-[13.5px] text-muted">{p.closed ? "Poll closed" : p.multi ? "Pick one or more" : "Pick one"} · <span className="num">{p.voters}</span> voted</p>
      {p.options.map((o) => (
        <label key={o.id} className={cx("relative flex min-h-12 items-center gap-3 overflow-hidden rounded-[12px] border px-3", o.mine ? "border-teal" : "border-line")}>
          <span aria-hidden className="absolute inset-y-0 left-0 bg-teal-soft" style={{ width: `${Math.round((o.votes / total) * PERCENT)}%` }} />
          <input type={p.multi ? "checkbox" : "radio"} name="option" value={o.id} defaultChecked={o.mine} disabled={p.closed} className="relative h-5 w-5" />
          <span className="relative flex-1">{o.label}</span>
          <span className="num relative text-[14px] text-muted">{o.votes}</span>
        </label>
      ))}
      {!p.closed && <button type="submit" className="btn btn-secondary min-h-11 justify-self-start">Vote</button>}
    </form>
  );
}

// A poll, checklist or event card inside a message bubble (BarnLine M18). Every tap is checked by the database.
export function ChatObjectView({ threadId, messageId, o }: { threadId: string; messageId: string; o: ChatObject }) {
  if (o.kind === "poll") {
    return (
      <div className="grid gap-2">
        <PollView threadId={threadId} messageId={messageId} p={o} />
        {o.mine && !o.closed && (
          <form action={objectToolAction}>{hid(threadId, messageId, "close")}<button type="submit" className="btn btn-ghost min-h-11">Close poll</button></form>
        )}
      </div>
    );
  }
  if (o.kind === "checklist") {
    return (
      <div className="grid gap-1">
        <ul className="grid gap-1">
          {o.items.map((i) => (
            <li key={i.id}>
              <form action={objectToolAction}>{hid(threadId, i.id, i.done ? "untick" : "tick")}
                <button type="submit" aria-pressed={i.done} className="flex min-h-12 w-full items-center gap-3 rounded-[10px] px-2 text-left hover:bg-soft">
                  <span aria-hidden className={cx("grid h-6 w-6 place-items-center rounded-[6px] border-2", i.done ? "border-teal bg-teal text-white" : "border-line")}>{i.done ? "✓" : ""}</span>
                  <span className={cx("flex-1", i.done && "text-muted line-through")}>{i.label}</span>
                  {i.done_by && <span className="text-[13px] text-muted">{i.done_by}</span>}
                </button>
              </form>
            </li>
          ))}
        </ul>
        <form action={objectToolAction} className="flex gap-2">{hid(threadId, messageId, "add")}
          <label htmlFor={`add-${messageId}`} className="sr-only">Add an item</label>
          <input id={`add-${messageId}`} name="label" required maxLength={200} placeholder="Add an item" className="input min-h-11 flex-1" />
          <button type="submit" className="btn btn-secondary min-h-11">Add</button>
        </form>
      </div>
    );
  }
  return (
    <Link href={`/event/${o.id}`} className="grid gap-0.5 rounded-[12px] border border-line bg-card px-3 py-2 no-underline">
      <span className="font-semibold text-ink">{o.name}</span>
      <span className="text-[14px] text-muted">{[o.starts_on, o.ends_on && o.ends_on !== o.starts_on ? `to ${o.ends_on}` : null, o.place].filter(Boolean).join(" · ")}</span>
      <span className="text-[14px] font-semibold">See the event and RSVP</span>
    </Link>
  );
}
