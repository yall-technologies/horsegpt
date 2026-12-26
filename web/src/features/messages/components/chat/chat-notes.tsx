"use client";
import { Icon } from "@core/ui";
import { useBrowserValue } from "@core/ui/use-browser-value";
import { DAY_MS, ICON } from "../../config/ui";
import type { ChatHead, ChatMessage } from "../../domain/types";

/** What to know before reading: pinned messages, a care note in a new chat, and covered phone numbers. */
export function ChatNotes({ head, pins, careDays, failed }: { head: ChatHead; pins: ChatMessage[]; careDays: number; failed: boolean }) {
  const started = head.started_at ? Date.parse(head.started_at) : 0;
  const fresh = useBrowserValue(() => started > Date.now() - careDays * DAY_MS, false);
  return (
    <>
      {failed ? <p role="alert" className="error-box">The messages didn&rsquo;t load. Reload the page to try again.</p> : null}
      {fresh && (head.kind === "direct" || head.kind === "page") ? (
        <p className="flex items-start gap-2 rounded-[12px] border border-line bg-side px-3 py-2 text-[14.5px] text-muted">
          <Icon name="shield" size={ICON.normal} className="mt-0.5 shrink-0" />New chat. Never send a deposit or a password to someone you haven&rsquo;t checked.{head.covers_contacts ? " Phone numbers and emails are covered here." : ""}
        </p>
      ) : null}
      {pins.length ? (
        <details className="rounded-[12px] border border-line bg-side px-3">
          <summary className="flex min-h-12 cursor-pointer items-center gap-2 text-[15px] font-semibold"><Icon name="pin" size={ICON.normal} />{pins.length === 1 ? "1 pinned message" : `${pins.length} pinned messages`}</summary>
          <ul className="grid gap-1 pb-2">{pins.map((m) => <li key={m.id}><a href={`#m-${m.id}`} className="inline-flex min-h-11 items-center text-[15px]">From {m.mine ? "you" : m.sender_name}</a></li>)}</ul>
        </details>
      ) : null}
    </>
  );
}
