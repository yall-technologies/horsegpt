"use client";
import { useActionState } from "react";
import { catchUpAction, type CatchUpState } from "../actions/catch-up-action";
import { aiChatAction } from "../actions/ai-chat-action";

// The Catch me up card at the top of a busy chat. Off until the member turns it on (then the button reads their
// unread messages through the AI connector, for them alone). Points link to the message they came from.
export function CatchUpCard({ threadId, unread, summariesOn, since }: { threadId: string; unread: number; summariesOn: boolean; since: string | null }) {
  const [s, run, pending] = useActionState<CatchUpState, FormData>(catchUpAction, {});
  return (
    <section aria-label="Catch me up" className="grid gap-2 rounded-[14px] border border-line bg-soft p-3">
      <p className="font-semibold"><span className="num">{unread}</span> unread {unread === 1 ? "message" : "messages"}</p>
      {!summariesOn ? (
        <form action={aiChatAction} className="grid gap-2">
          <p className="text-[14.5px]">Catch me up sends your unread messages to HorseGPT&rsquo;s AI for a short summary, just for you. Nothing is kept or used for training.</p>
          <input type="hidden" name="thread" value={threadId} /><input type="hidden" name="tool" value="summaries" /><input type="hidden" name="on" value="1" />
          <button type="submit" className="btn btn-secondary min-h-11 justify-self-start">Turn on Catch me up</button>
        </form>
      ) : (
        <form action={run}>
          <input type="hidden" name="thread" value={threadId} />{since && <input type="hidden" name="since" value={since} />}
          <button type="submit" disabled={pending} className="btn btn-secondary min-h-11">{pending ? "Reading your unread messages…" : "Catch me up"}</button>
        </form>
      )}
      {s.error && <p role="alert">{s.error}</p>}
      {s.points && (
        <ul className="grid list-disc gap-1 pl-5" aria-label="Summary">
          {s.points.map((p, i) => <li key={i}>{p.text}{p.id && <> <a href={`#m-${p.id}`} className="font-semibold underline">See message</a></>}</li>)}
        </ul>
      )}
    </section>
  );
}
