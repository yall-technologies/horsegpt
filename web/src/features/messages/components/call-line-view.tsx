import Link from "next/link";
import { Icon } from "@core/ui";
import { callLineText, type CallLine } from "../domain/call";
import { callStartAction } from "../actions/call-start-action";

// The line a finished call leaves in the chat: kind and length, or missed with "Call back" and "Leave a voice note".
export function CallLineView({ threadId, l, canCall }: { threadId: string; l: CallLine; canCall: boolean }) {
  return (
    <div className="grid gap-2">
      <p className="inline-flex items-center gap-2 font-semibold"><Icon name={l.kind === "video" ? "video" : "speaker"} size={18} />{callLineText(l)}</p>
      {!l.missed && <Link href={`/messages/call/${l.call}/recap`} className="inline-flex min-h-11 items-center text-[14.5px] font-semibold underline">Recap</Link>}
      {l.missed && canCall && (
        <div className="flex flex-wrap gap-2">
          {l.kind !== "room" && (
            <form action={callStartAction}>
              <input type="hidden" name="thread" value={threadId} /><input type="hidden" name="kind" value={l.kind} />
              <button type="submit" className="btn btn-secondary min-h-11">Call back</button>
            </form>
          )}
          <Link href={`/messages/${threadId}`} className="btn btn-ghost min-h-11">Leave a voice note</Link>
        </div>
      )}
    </div>
  );
}
